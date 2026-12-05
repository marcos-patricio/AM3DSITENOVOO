#!/usr/bin/env python3
"""Real isolated Auth/SMTP + Chromium/Firefox. No production input or public ports."""
import importlib.util
import copy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

REPO = Path(__file__).resolve().parents[2]
PIN = '06504ef51d542a06614daf357d652441ab0f55f5'
PLAYWRIGHT = 'mcr.microsoft.com/playwright:v1.58.2-noble'


def tracked(path):
    return subprocess.check_output(['git', '-C', str(REPO), 'show', PIN + ':' + path])


def main():
    if sys.platform != 'linux':
        raise RuntimeError('Requires disposable Linux Docker (CI or VPS); never runs on the user desktop.')
    support = Path(tempfile.mkdtemp(prefix='am3d-auth-support-', dir='/var/tmp'))
    support.chmod(0o700)
    # Read immutable, already homologated harness only. Never check out/change PR23.
    for name in ['run.py', 'baseline.mjs', 'gateway.mjs', 'single-cpu.cjs']:
        (support / name).write_bytes(tracked('scripts/homologation/' + name))
    (support / 'legacy-sql.mjs').write_bytes(tracked('tests/fixtures/legacy-sql.mjs'))
    (support / 'hardening.sql').write_bytes(tracked('supabase/migrations/202612040005_security_advisor_hardening.sql'))
    (support / 'legacy-callback.ts').write_bytes(subprocess.check_output(['git','-C',str(REPO),'show','be9e812da059530c3ed3a57da7c84c5708697553:app/auth/callback/route.ts']))
    baseline = (support / 'baseline.mjs').read_text().replace('/src/tests/fixtures/legacy-sql.mjs', '/support/legacy-sql.mjs')
    baseline = baseline.replace("await read('supabase/migrations/202612040005_security_advisor_hardening.sql')", "await fs.readFile('/support/hardening.sql','utf8')")
    baseline += '''
await fs.appendFile('/results/baseline.sql', `
CREATE FUNCTION public.test_expire_email(p_email text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 UPDATE auth.users SET confirmation_sent_at=now()-interval '2 days',recovery_sent_at=now()-interval '2 days' WHERE email=p_email;
$$;
REVOKE ALL ON FUNCTION public.test_expire_email(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.test_expire_email(text) TO service_role;
`);
'''
    (support / 'baseline.mjs').write_text(baseline)
    gateway = (support / 'gateway.mjs').read_text().replace("import http from 'node:http';", "import http from 'node:http';\nimport fs from 'node:fs';")
    gateway = gateway.replace(' const route=routes.find', " if(request.url==='/test-templates/confirm.html'||request.url==='/test-templates/reset.html'){response.writeHead(200,{'Content-Type':'text/html'});response.end(fs.readFileSync('/support/'+(request.url.includes('confirm')?'confirm':'reset')+'.html'));return;}\n const route=routes.find")
    (support / 'gateway.mjs').write_text(gateway)
    for name, source in [('confirm', 'confirm-signup'), ('reset', 'reset-password')]:
        (support / (name + '.html')).write_bytes((REPO / 'docs/auth-email' / (source + '.html')).read_bytes())
    (support / 'services.mjs').write_bytes((REPO / 'scripts/auth-homologation/services.mjs').read_bytes())
    spec = importlib.util.spec_from_file_location('isolated_auth_harness', support / 'run.py')
    runner = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(runner)
    runner.REPO, runner.SUPPORT = REPO, support
    runner.SOURCE_COMMIT = subprocess.check_output(['git','-C',str(REPO),'rev-parse','HEAD'],text=True).strip()
    original_resources = runner.resources
    def resources():
        result = original_resources()
        if result['memoryAvailableMiB'] < 3400:
            raise RuntimeError('Real browsers require >=3400 MiB available; no existing workloads will be stopped.')
        return result
    runner.resources = resources
    original_config = runner.compose_config
    report_root = None
    def config(root, env):
        nonlocal report_root
        report_root = root
        result = original_config(root, env)
        auth = result['services']['auth']['environment']
        auth.update({'GOTRUE_MAILER_TEMPLATES_CONFIRMATION':'http://gateway:8000/test-templates/confirm.html',
                     'GOTRUE_MAILER_TEMPLATES_RECOVERY':'http://gateway:8000/test-templates/reset.html',
                     'GOTRUE_MAILER_OTP_EXP':'3600'})
        browser = copy.deepcopy(result['services']['runner'])
        browser.update({'image': PLAYWRIGHT, 'mem_limit':'1024m','memswap_limit':'1024m','cpus':0.7,
                        'network_mode':'service:app','shm_size':'256m'})
        browser['volumes'].append(str(root / 'browser') + ':/browser:ro')
        result['services']['browser'] = browser
        return result
    runner.compose_config = config
    original_command = runner.command
    installed = False
    def command(args, **kwargs):
        nonlocal installed
        if 'runner' in args and args[-1] in ['before','after']:
            args = [item if item != 'runner' else 'browser' for item in args]
        result = original_command(args, **kwargs)
        # Install browser driver before the network-isolated testing phase.
        if not installed and args[:3] == ['docker','run','--rm'] and 'ci' in args:
            installed = True
            envfile = Path(args[args.index('--env-file')+1])
            browser = envfile.parent / 'browser'
            browser.mkdir(mode=0o700)
            original_command(['docker','run','--rm','--label','am3d.test='+envfile.parent.name,'--memory=512m','--pids-limit=256',
                '--security-opt=no-new-privileges:true','--cap-drop=ALL',
                '--user',str(os.getuid())+':'+str(os.getgid()),'-e','HOME=/tmp','-e','NPM_CONFIG_CACHE=/tmp/npm-cache',
                '-v',str(browser)+':/browser','-w','/browser',
                PLAYWRIGHT,'npm','install','--no-save','--ignore-scripts','--package-lock=false','playwright@1.58.2'],
                stdout=kwargs.get('stdout'),stderr=kwargs.get('stderr'))
        return result
    runner.command = command
    result = runner.main()
    if report_root and (report_root / 'report.json').exists():
        report = json.loads((report_root / 'report.json').read_text())
        report['harnessCommit'] = PIN
        report['limitations'] = ['Synthetic public baseline, not a production database copy.',
            'Real GoTrue and Mailpit SMTP; real Chromium and Firefox; mobile is an isolated emulated context, not a physical device.',
            'External Google OAuth, Resend delivery/DNS and physical devices require manual homologation.']
        (report_root / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        summary = ['# Real Auth/SMTP browser report', 'Status: '+report['status']]
        for phase in report['phases']:
            summary += ['## '+phase['state']] + ['- '+case['status']+': '+case['name'] for case in phase['cases']]
        summary += ['## Limits'] + report['limitations']
        (report_root / 'report.md').write_text('\n'.join(summary)+'\n')
    return result


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        print('Isolated Auth preflight failed. No production operation performed.', file=sys.stderr)
        sys.exit(1)
