#!/usr/bin/env python3
"""Disposable REAL Auth/Storage tests. No production URL, dump, password or host port input."""
import argparse
import base64
import datetime
import hashlib
import hmac
import json
import os
import re
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tarfile
import time

SOURCE_COMMIT = '3304801eff774ee21be3d01038cbccd8d67e9d38'
IMAGES = {'db': 'supabase/postgres:17.6.1.136', 'auth': 'supabase/gotrue:v2.199.0',
          'storage': 'supabase/storage-api:v1.98.7', 'rest': 'postgrest/postgrest:v14.18',
          'mail': 'axllent/mailpit:v1.34.1', 'gateway': 'node:22.23.5-bookworm-slim',
          'node': 'node:22.23.5-bookworm-slim'}
SUPPORT = Path(__file__).resolve().parent
REPO = SUPPORT.parent.parent


def command(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def output(args):
    return subprocess.check_output(args, text=True).strip()


def resources():
    if sys.platform != 'linux':
        raise RuntimeError('Execute no VPS Linux; este instalador não altera o Windows.')
    for binary in ('docker', 'git'):
        if not shutil.which(binary):
            raise RuntimeError('Pré-requisito ausente: ' + binary)
    endpoints = [output(['docker', 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'])]
    if os.environ.get('DOCKER_HOST'):
        endpoints.append(os.environ['DOCKER_HOST'])
    if any(not endpoint.startswith('unix://') for endpoint in endpoints):
        raise RuntimeError('Docker remoto recusado: usar somente o socket Unix local do VPS.')
    command(['docker', 'compose', 'version'], stdout=subprocess.DEVNULL)
    command(['docker', 'info'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if output(['git', '-C', str(REPO), 'rev-parse', SOURCE_COMMIT]) != SOURCE_COMMIT:
        raise RuntimeError('Commit fonte 3304801 não disponível no checkout.')
    mem = {line.split(':')[0]: int(line.split()[1]) for line in Path('/proc/meminfo').read_text().splitlines() if line.startswith(('MemTotal:', 'MemAvailable:'))}
    result = {'memoryTotalMiB': mem['MemTotal'] // 1024, 'memoryAvailableMiB': mem['MemAvailable'] // 1024,
              'diskFreeGiB': shutil.disk_usage('/var/tmp').free // (1024 ** 3), 'cpus': os.cpu_count()}
    if result['memoryAvailableMiB'] < 2458 or result['diskFreeGiB'] < 12:
        raise RuntimeError('Recursos insuficientes: requer MemAvailable >=2458 MiB e disco /var/tmp >=12 GiB. Nenhum container será parado para liberar recursos.')
    return result


def jwt(secret, role):
    def part(value):
        return base64.urlsafe_b64encode(json.dumps(value, separators=(',', ':')).encode()).decode().rstrip('=')
    body = part({'alg': 'HS256', 'typ': 'JWT'}) + '.' + part({'iss': 'supabase', 'role': role, 'iat': int(time.time()), 'exp': int(time.time()) + 7200})
    return body + '.' + base64.urlsafe_b64encode(hmac.new(secret.encode(), body.encode(), hashlib.sha256).digest()).decode().rstrip('=')


def compose_config(root, env):
    def service(image, memory, cpu, **extra):
        return dict(image=IMAGES[image], restart='no', init=True, mem_limit=memory, memswap_limit=memory,
                    cpus=cpu, pids_limit=256, security_opt=['no-new-privileges:true'],
                    logging={'driver': 'json-file', 'options': {'max-size': '5m', 'max-file': '1'}}, **extra)
    password = env['TEST_DB_PASSWORD']
    services = {
        'db': service('db', '512m', 0.35, environment={'POSTGRES_PASSWORD': password, 'PGPASSWORD': password, 'POSTGRES_DB': 'postgres',
                                                    'PGDATABASE': 'postgres', 'PGPORT': '5432', 'POSTGRES_PORT': '5432', 'JWT_EXP': '3600'},
                      volumes=['db-data:/var/lib/postgresql/data'],
                      command=['postgres', '-c', 'config_file=/etc/postgresql/postgresql.conf', '-c', 'listen_addresses=*', '-c', 'port=5432', '-c', 'shared_buffers=64MB',
                               '-c', 'max_connections=40', '-c', 'work_mem=2MB', '-c', 'maintenance_work_mem=32MB']),
        'auth': service('auth', '128m', 0.2, environment={
            'GOTRUE_API_HOST': '0.0.0.0', 'GOTRUE_API_PORT': '9999', 'API_EXTERNAL_URL': 'http://gateway:8000/auth/v1',
            'GOTRUE_DB_DRIVER': 'postgres', 'GOTRUE_DB_DATABASE_URL': f'postgres://supabase_auth_admin:{password}@db:5432/postgres',
            'GOTRUE_SITE_URL': 'http://localhost:3000', 'GOTRUE_URI_ALLOW_LIST': 'http://localhost:3000/auth/callback*',
            'GOTRUE_DISABLE_SIGNUP': 'false', 'GOTRUE_EXTERNAL_EMAIL_ENABLED': 'true', 'GOTRUE_EXTERNAL_PHONE_ENABLED': 'false',
            'GOTRUE_MAILER_AUTOCONFIRM': 'false', 'GOTRUE_JWT_SECRET': env['TEST_JWT_SECRET'], 'GOTRUE_JWT_AUD': 'authenticated',
            'GOTRUE_JWT_DEFAULT_GROUP_NAME': 'authenticated', 'GOTRUE_JWT_ADMIN_ROLES': 'service_role', 'GOTRUE_JWT_EXP': '3600',
            'GOTRUE_PASSWORD_MIN_LENGTH': '12', 'GOTRUE_SMTP_HOST': 'mail', 'GOTRUE_SMTP_PORT': '1025',
            'GOTRUE_SMTP_ADMIN_EMAIL': 'no-reply@example.com', 'GOTRUE_SMTP_SENDER_NAME': 'AM3D disposable tests',
            'GOTRUE_SMTP_MAX_FREQUENCY': '1s', 'GOTRUE_RATE_LIMIT_EMAIL_SENT': '100',
            'GOTRUE_MAILER_URLPATHS_CONFIRMATION': '/auth/v1/verify', 'GOTRUE_MAILER_URLPATHS_RECOVERY': '/auth/v1/verify'}),
        'rest': service('rest', '64m', 0.15, environment={
            'PGRST_DB_URI': f'postgres://authenticator:{password}@db:5432/postgres', 'PGRST_DB_SCHEMAS': 'public',
            'PGRST_DB_ANON_ROLE': 'anon', 'PGRST_JWT_SECRET': env['TEST_JWT_SECRET'], 'PGRST_DB_POOL': '4'}),
        'storage': service('storage', '320m', 0.25, environment={
            'ANON_KEY': env['NEXT_PUBLIC_SUPABASE_ANON_KEY'], 'SERVICE_KEY': env['SUPABASE_SERVICE_ROLE_KEY'],
            'AUTH_JWT_SECRET': env['TEST_JWT_SECRET'], 'DATABASE_URL': f'postgres://supabase_storage_admin:{password}@db:5432/postgres',
            'STORAGE_PUBLIC_URL': 'http://gateway:8000', 'STORAGE_BACKEND': 'file', 'FILE_STORAGE_BACKEND_PATH': '/var/lib/storage',
            'TENANT_ID': 'disposable', 'GLOBAL_S3_BUCKET': 'disposable', 'REGION': 'local', 'FILE_SIZE_LIMIT': '10485760',
            'ENABLE_IMAGE_TRANSFORMATION': 'false', 'NODE_OPTIONS': '--max-old-space-size=192', 'DATABASE_POOL_MAX': '4'},
            tmpfs=['/var/lib/storage:rw,mode=1777,size=33554432']),
        'mail': service('mail', '64m', 0.1, environment={'MP_MAX_MESSAGES': '30', 'MP_SMTP_AUTH_ACCEPT_ANY': 'true', 'MP_SMTP_AUTH_ALLOW_INSECURE': 'true'}),
        'gateway': service('gateway', '64m', 0.1, volumes=[str(SUPPORT) + ':/support:ro'],
                           command=['node', '--max-old-space-size=32', '/support/gateway.mjs']),
        'app': service('node', '512m', 0.35, working_dir='/src', volumes=[str(root / 'src') + ':/src'],
                       environment={k: v for k, v in env.items() if not k.startswith('TEST_')},
                       command=['node', 'node_modules/next/dist/bin/next', 'start', '-H', '0.0.0.0', '-p', '3000']),
        'runner': service('node', '256m', 0.25, working_dir='/src', volumes=[str(root / 'src') + ':/src:ro',
                          str(SUPPORT) + ':/support:ro', str(root / 'results') + ':/results'], environment=env,
                          command=['node', '/support/services.mjs', 'wait'])}
    return {'services': services, 'networks': {'default': {'internal': True}}, 'volumes': {'db-data': {}}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true', help='Criar e testar stack descartável; padrão: só pré-requisitos')
    args = parser.parse_args()
    initial = resources()
    print(json.dumps({'preflight': initial, 'sourceCommit': SOURCE_COMMIT}, ensure_ascii=False), flush=True)
    if not args.run:
        return 0
    project = 'am3dpr23-' + datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H%M%S') + '-' + secrets.token_hex(4)
    root = Path('/var/tmp') / project
    root.mkdir(mode=0o700)
    os.umask(0o077)
    (root / 'src').mkdir()
    (root / 'results').mkdir()
    report = {'status': 'running', 'sourceCommit': SOURCE_COMMIT, 'project': project, 'resources': initial,
              'existingContainersUntouched': True, 'publicPorts': [], 'productionAccess': False,
              'testOnlyBuildOverrides': {'cpus': 1, 'webpackMemoryOptimizations': True, 'webpackBuildWorker': True},
              'limitations': ['Synthetic supported legacy baseline from repository; not a copy of the 57-table production dump.',
                              'Google OAuth provider, production SMTP/DNS, browser/mobile and Bambu Studio are not tested here.'], 'phases': []}
    compose = ['docker', 'compose', '-p', project, '-f', str(root / 'compose.json')]
    phase = 'prepare'
    last_phase = [None]
    secrets_to_hide = []
    def redact(value):
        for secret in secrets_to_hide:
            value = value.replace(secret, '[test-secret]')
        value = re.sub(r'eyJ[A-Za-z0-9_.-]+', '[test-token]', value)
        value = re.sub(r'(?i)(Bearer\s+)[^\s"\']+', r'\1[test-token]', value)
        value = re.sub(r'(?i)((?:token|code|password|key)=)[^&\s"\']+', r'\1[redacted]', value)
        return value
    def run(args, stdin=None):
        if last_phase[0] != phase:
            print('Etapa: ' + phase, flush=True)
            last_phase[0] = phase
        with (root / 'private.log').open('a') as log:
            command(args, input=stdin, text=True, stdout=log, stderr=log)
    def sql(value):
        run(compose + ['exec', '-T', 'db', 'psql', '-X', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], value)
    try:
        # git archive excludes every untracked .env, backup, private file and local cache.
        archive = root / 'source.tar'
        with archive.open('wb') as stream:
            command(['git', '-C', str(REPO), 'archive', SOURCE_COMMIT], stdout=stream)
        with tarfile.open(archive) as source:
            source.extractall(root / 'src', filter='data')
        archive.unlink()
        # Resource-only override in the freshly archived COPY, never in REPO.
        # A separate webpack worker releases compiler memory before later phases.
        config = root / 'src' / 'next.config.ts'
        content = config.read_text()
        if content.count('export default nextConfig;') != 1:
            raise RuntimeError('Unexpected build configuration contract')
        config.write_text(content.replace('export default nextConfig;',
            'nextConfig.experimental = {...nextConfig.experimental, cpus: 1, webpackMemoryOptimizations: true, webpackBuildWorker: true};\nexport default nextConfig;'))
        secret = secrets.token_hex(32)
        env = {'NODE_ENV': 'production', 'NEXT_TELEMETRY_DISABLED': '1', 'NEXT_PUBLIC_SUPABASE_URL': 'http://gateway:8000',
               'NEXT_PUBLIC_SUPABASE_ANON_KEY': jwt(secret, 'anon'), 'SUPABASE_SERVICE_ROLE_KEY': jwt(secret, 'service_role'),
               'SITE_URL': 'http://localhost:3000', 'DOWNLOAD_HASH_SECRET': secrets.token_hex(32), 'DOWNLOAD_IP_HEADER': 'x-real-ip',
               'ADMIN_EMAIL': 'admin@example.com', 'NEXT_PUBLIC_ADMIN_EMAIL': 'admin@example.com',
               'TEST_DB_PASSWORD': secrets.token_hex(32), 'TEST_JWT_SECRET': secret, 'TEST_PASSWORD': secrets.token_hex(16)}
        secrets_to_hide.extend([v for k, v in env.items() if 'KEY' in k or 'SECRET' in k or 'PASSWORD' in k])
        (root / 'node.env').write_text(''.join(k + '=' + v + '\n' for k, v in env.items()))
        (root / 'compose.json').write_text(json.dumps(compose_config(root, env), indent=2))
        print('Diretório privado: ' + str(root), flush=True)
        for image in dict.fromkeys(IMAGES.values()):
            phase = 'pull:' + image
            run(['docker', 'pull', image])
        report['images'] = {k: output(['docker', 'image', 'inspect', v, '--format', '{{.Id}}']) for k, v in IMAGES.items()}
        # Internet only for installation. No production secrets and no host/socket mounts.
        phase = 'npm-ci'
        builder = ['docker', 'run', '--rm', '--label', 'am3d.test=' + project, '--memory=1792m', '--memory-swap=1792m',
                   '--cpus=.65', '--pids-limit=256', '--security-opt=no-new-privileges:true', '--cap-drop=ALL',
                   '--user', str(os.getuid()) + ':' + str(os.getgid()), '-e', 'HOME=/tmp', '-e', 'NPM_CONFIG_CACHE=/tmp/npm-cache',
                   '--env-file', str(root / 'node.env'), '-e', 'NODE_OPTIONS=--max-old-space-size=768',
                   '-e', 'UV_THREADPOOL_SIZE=1', '-e', 'MALLOC_ARENA_MAX=2', '-v', str(root / 'src') + ':/src', '-w', '/src']
        run(builder + [IMAGES['node'], 'npm', 'ci', '--include=dev', '--no-audit', '--no-fund'])
        phase = 'next-build-offline'
        run(builder + ['--network=none', '-v', str(SUPPORT) + ':/support:ro', '-e', 'RAYON_NUM_THREADS=1',
                       '-e', 'NODE_OPTIONS=--max-old-space-size=768 --require=/support/single-cpu.cjs',
                       IMAGES['node'], 'npm', 'run', 'build'])
        resources()  # refuse to start services if other workloads have consumed the headroom
        phase = 'database'
        run(compose + ['up', '-d', 'db'])
        for _ in range(120):
            # The entrypoint's temporary initialization server is socket-only.
            # Never bootstrap/start clients until the FINAL TCP server is ready.
            ready = subprocess.run(compose + ['exec', '-T', 'db', 'pg_isready', '-h', '127.0.0.1', '-p', '5432', '-U', 'supabase_admin', '-d', 'postgres'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if ready.returncode == 0:
                break
            time.sleep(2)
        else:
            raise RuntimeError('Database readiness timeout')
        sql("\\getenv pw POSTGRES_PASSWORD\n" + '\n'.join("ALTER ROLE " + role + " WITH LOGIN PASSWORD :'pw';" for role in ('authenticator', 'supabase_auth_admin', 'supabase_storage_admin')) + '\n')
        phase = 'real-services-readiness'
        run(compose + ['up', '-d', 'mail', 'auth', 'storage', 'rest', 'gateway'])
        run(compose + ['run', '--rm', '--no-deps', 'runner', 'node', '/support/services.mjs', 'wait'])
        phase = 'synthetic-baseline'
        run(compose + ['run', '--rm', '--no-deps', 'runner', 'node', '/support/baseline.mjs'])
        sql((root / 'results' / 'baseline.sql').read_text())
        phase = 'app'
        run(compose + ['up', '-d', 'app'])
        phase = 'before'
        run(compose + ['run', '--rm', '--no-deps', 'runner', 'node', '/support/services.mjs', 'before'])
        report['phases'].append(json.loads((root / 'results' / 'before.json').read_text()))
        phase = 'migration'
        sql((root / 'results' / 'hardening.sql').read_text())
        # Purge per-process app cache, but keep the same real Auth/Storage and fictitious users.
        run(compose + ['restart', 'app'])
        phase = 'after'
        run(compose + ['run', '--rm', '--no-deps', 'runner', 'node', '/support/services.mjs', 'after'])
        report['phases'].append(json.loads((root / 'results' / 'after.json').read_text()))
        probe = "SELECT json_build_object('applied',after_state IS NOT NULL,'rolled_back',rolled_back_at IS NOT NULL,'unchanged_since_apply',after_state=am3d_security_private.advisor_state()) FROM am3d_security_private.advisor_rollback WHERE version='202612040005';"
        report['migrationState'] = json.loads(output(compose + ['exec', '-T', 'db', 'psql', '-X', '-U', 'supabase_admin', '-d', 'postgres', '-Atc', probe]))
        if report['migrationState'] != {'applied': True, 'rolled_back': False, 'unchanged_since_apply': True}:
            raise RuntimeError('Unexpected migration snapshot state')
        phase = 'isolation'
        ids = output(compose + ['ps', '-q']).splitlines()
        inspect = json.loads(output(['docker', 'inspect'] + ids))
        if any(c['HostConfig']['PortBindings'] for c in inspect):
            raise RuntimeError('Unexpected published ports')
        networks = set(n for c in inspect for n in c['NetworkSettings']['Networks'])
        if len(networks) != 1 or not json.loads(output(['docker', 'network', 'inspect', next(iter(networks))]))[0]['Internal']:
            raise RuntimeError('Unexpected network isolation')
        report['status'] = 'passed_local_scope'
    except (Exception, KeyboardInterrupt) as error:
        report['status'] = 'failed'
        report['failurePhase'] = phase
        report['error'] = redact(str(error))
        print('Falha na etapa ' + phase + '; consultar private.log localmente (não compartilhar sem revisão).', flush=True)
    finally:
        for name in ('before', 'after'):
            result_file = root / 'results' / (name + '.json')
            if result_file.exists() and not any(p['state'] == name for p in report['phases']):
                report['phases'].append(json.loads(result_file.read_text()))
        if (root / 'compose.json').exists():
            with (root / 'private-services.log').open('w') as logs:
                subprocess.run(compose + ['logs', '--no-color', '--tail=100'], stdout=logs, stderr=logs)
            if report['status'] != 'passed_local_scope':
                diagnostics = {}
                for filename in ('private.log', 'private-services.log'):
                    if (root / filename).exists():
                        lines = (root / filename).read_text(errors='replace').splitlines()
                        for line in lines if filename == 'private-services.log' else lines[-120:]:
                            if re.search(r'error|fatal|denied|fail|npm ERR|exception|ENOENT|EACCES', line, re.I):
                                category = line.split('|', 1)[0].strip() if '|' in line else filename
                                diagnostics.setdefault(category, []).append(line[:600])
                report['diagnostics'] = [redact(line) for group in diagnostics.values() for line in group[-4:]][:40]
            try:
                run(compose + ['down', '--volumes', '--remove-orphans'])
                report['cleanup'] = 'only-this-unique-compose-project'
            except Exception:
                report['cleanup'] = 'failed-check-private-log'
                report['status'] = 'failed'
        # A cancelled docker-run preparation may outlive its CLI. Only remove
        # containers carrying the freshly generated, exact test label.
        try:
            leftovers = output(['docker', 'ps', '-aq', '--filter', 'label=am3d.test=' + project]).splitlines()
            for container in leftovers:
                label = output(['docker', 'inspect', container, '--format', '{{index .Config.Labels "am3d.test"}}'])
                if label != project:
                    raise RuntimeError('Cleanup label mismatch')
                run(['docker', 'rm', '-f', container])
        except Exception:
            report['cleanup'] = 'failed-check-private-log'
            report['status'] = 'failed'
        report['finishedAt'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        (root / 'report.json').write_text(redact(json.dumps(report, indent=2, ensure_ascii=False)) + '\n')
        lines = ['# AM3DBR Auth/Storage — relatório automático', '', 'Status: ' + report['status'], 'Código: ' + SOURCE_COMMIT, '']
        for item in report['phases']:
            lines += ['## ' + item['state']] + ['- ' + c['status'] + ': ' + c['name'] for c in item['cases']]
        lines += ['', 'Limitações:'] + ['- ' + item for item in report['limitations']]
        if 'failurePhase' in report:
            lines += ['', 'Falha: ' + report['failurePhase']]
        (root / 'report.md').write_text('\n'.join(lines) + '\n')
        print('Relatório compartilhável: ' + str(root / 'report.json'), flush=True)
        print('Resumo: ' + str(root / 'report.md'), flush=True)
        print('Resultado: ' + report['status'], flush=True)
    return 0 if report['status'] == 'passed_local_scope' else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as error:
        print('Pré-requisito/instalação recusado: ' + str(error), file=sys.stderr)
        sys.exit(1)
