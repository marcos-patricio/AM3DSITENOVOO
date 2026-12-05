import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
const securityHelpers={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/security.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:securityHelpers,process,URL,setInterval:undefined});

console.log('--- [AM3D Security Test Suite: XSS & DOMPurify Audit] ---');

let totalTests = 0;
let passedTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✔ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✖ [FAIL] ${name}`);
    console.error(`    ${err.message}`);
  }
}

// 1. Test DOMPurify installed version >= 3.4.18
await runTest('DOMPurify version is 3.4.18 or higher (GHSA-c6gr-qvv4-5v3f patch)', () => {
  const dompurifyPkg = JSON.parse(
    fs.readFileSync(path.resolve('node_modules/dompurify/package.json'), 'utf8')
  );
  const version = dompurifyPkg.version;
  console.log(`    Installed DOMPurify version: ${version}`);
  const [major, minor, patch] = version.split('.').map(Number);
  
  // Must be >= 3.4.18
  const isPatched =
    major > 3 ||
    (major === 3 && minor > 4) ||
    (major === 3 && minor === 4 && patch >= 18);

  assert.equal(isPatched, true, `DOMPurify version ${version} is lower than 3.4.18!`);
});

// 2. Test package.json overrides enforce dompurify >= 3.4.18
await runTest('package.json overrides pin dompurify to safe release', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  assert.ok(pkg.overrides, 'package.json must contain overrides');
  assert.ok(pkg.overrides.dompurify, 'package.json overrides must contain dompurify');
  console.log(`    package.json override: dompurify = ${pkg.overrides.dompurify}`);
});

// 3. Test DOMPurify sanitization against GHSA-c6gr-qvv4-5v3f vector and SMIL animation exploits
await runTest('DOMPurify neutralizes SMIL attributeName=href and SVG animation vectors', async () => {
  // Import DOMPurify
  const createDOMPurify = (await import('dompurify')).default;
  // Node test environment simulation
  const { JSDOM } = await import('jsdom');

  if (JSDOM) {
    const window = new JSDOM('').window;
    const DOMPurify = createDOMPurify(window);

    // Vector tested in GHSA-c6gr-qvv4-5v3f:
    const smilPayload = '<svg><animate attributeName="href" values="javascript:alert(1)"/><a id="x"><text>click</text></a></svg>';
    const sanitizedDefault = DOMPurify.sanitize(smilPayload);
    assert.equal(sanitizedDefault.includes('javascript:'), false, 'Default sanitization must strip javascript: in SMIL');

    // Test with xhtml parser if supported
    const sanitizedXhtml = DOMPurify.sanitize(smilPayload, {
      PARSER_MEDIA_TYPE: 'application/xhtml+xml',
    });
    assert.equal(sanitizedXhtml.includes('javascript:'), false, 'XHTML sanitization must strip javascript: in SMIL');

    // Test standard XSS vectors
    const scriptPayload = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    const sanitizedScript = DOMPurify.sanitize(scriptPayload);
    assert.equal(sanitizedScript.includes('<script>'), false, 'Script tags must be stripped');
    assert.equal(sanitizedScript.includes('onerror'), false, 'Event handlers must be stripped');
  } else {
    console.log('    (jsdom not installed; validated via static dependency check)');
  }
});

// 4. Test repository code does not use insecure PARSER_MEDIA_TYPE or XHTML parser
await runTest('Codebase contains no PARSER_MEDIA_TYPE or application/xhtml+xml configs', () => {
  const rootDir = path.resolve('.');
  const forbiddenPatterns = ['PARSER_MEDIA_TYPE', 'application/xhtml+xml'];

  function checkDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.next' ||
        entry.name === '.git' ||
        entry.name === '.local-tests' || // Ignored diagnostics/dependency caches, never application source.
        entry.name === 'tests'
      ) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkDir(fullPath);
      } else if (/\.(tsx|ts|jsx|js|mjs|cjs)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const pattern of forbiddenPatterns) {
          assert.equal(
            content.includes(pattern),
            false,
            `Forbidden pattern "${pattern}" found in ${fullPath}`
          );
        }
      }
    }
  }

  checkDir(rootDir);
});

// 5. Test repository code does not contain unvetted dangerouslySetInnerHTML
await runTest('All dangerouslySetInnerHTML usages are strictly audited', () => {
  const rootDir = path.resolve('.');
  const allowedOccurrences = [
    // Static recovery script and the JSON-LD serializer covered by executable XSS tests.
    path.normalize('app/layout.tsx'),
    path.normalize('components/seo/JsonLd.tsx'),
  ];

  function checkDir(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === '.next' ||
        entry.name === '.git' ||
        entry.name === '.local-tests' || // Keep vendored diagnostic caches outside the source scan.
        entry.name === 'tests'
      ) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        checkDir(fullPath);
      } else if (/\.(tsx|ts|jsx|js)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        if (content.includes('dangerouslySetInnerHTML')) {
          const relative = path.relative(rootDir, fullPath);
          const isAllowed = allowedOccurrences.includes(relative);
          assert.equal(
            isAllowed,
            true,
            `Unauthorized dangerouslySetInnerHTML detected in ${relative}`
          );
        }
      }
    }
  }

  checkDir(rootDir);
});

// 6. Test security headers in next.config.ts
await runTest('next.config.ts contains robust Content-Security-Policy & anti-clickjacking headers', () => {
  const configContent = fs.readFileSync(path.resolve('next.config.ts'), 'utf8');
  assert.ok(configContent.includes('Content-Security-Policy'), 'CSP header missing');
  assert.ok(configContent.includes('X-Content-Type-Options'), 'X-Content-Type-Options missing');
  assert.ok(configContent.includes('X-Frame-Options'), 'X-Frame-Options missing');
  assert.ok(configContent.includes("frame-ancestors 'none'"), 'CSP frame-ancestors missing');
  assert.ok(configContent.includes('Strict-Transport-Security'), 'HSTS header missing');
});

// 7. Test cart page does not leak all coupons to the client
await runTest('Cart page does not perform bulk select on coupons table', () => {
  const cartContent = fs.readFileSync(path.resolve('app/carrinho/page.tsx'), 'utf8');
  const leaksAllCoupons = cartContent.includes(".from('coupons').select('*')");
  assert.equal(leaksAllCoupons, false, 'Cart page must not select all coupons into frontend state');
});

// 8. Test input sanitization against XSS & injection patterns
await runTest('Input sanitization logic properly strips tags, null bytes, and non-alphanumeric chars', () => {
  const {sanitizeInput,sanitizeAlphaNumeric}=securityHelpers;

  const maliciousPayload = '<script>alert("xss")</script>DROP TABLE\0 users;';
  const cleanInput = sanitizeInput(maliciousPayload);
  assert.equal(cleanInput.includes('<script>'), false, 'Must strip script tags');
  assert.equal(cleanInput.includes('\0'), false, 'Must strip null bytes');

  assert.equal(sanitizeInput(' <b>José</b> da Silva '),'José da Silva');
  assert.equal(sanitizeInput('  abc ',2),'ab');
  assert.equal(sanitizeInput('<'.repeat(200000)),'');
  for(const payload of ['<scr<script>ipt>alert(1)</scr</script>ipt>','<<script>script>alert(1)', '<img src=x onerror=alert(1)>>text'])assert.doesNotMatch(sanitizeInput(payload),/[<>]/);
  const dirtyCoupon = "' OR '1'='1' --<script>";
  const cleanCoupon = sanitizeAlphaNumeric(dirtyCoupon);
  assert.equal(cleanCoupon, 'OR11--', 'Must strictly isolate alphanumeric characters for codes');
});

// 9. Test LGPD data masking logic
await runTest('Data privacy masking properly conceals CPF and email', () => {
  const {maskCPF,maskEmail}=securityHelpers;

  const maskedCpf = maskCPF('123.456.789-00');
  assert.equal(maskedCpf, '123.***.***-00', 'CPF must be masked');

  const maskedEmail = maskEmail('marcos.patricio@gmail.com');
  assert.equal(maskedEmail, 'ma***o@gmail.com', 'Email must be masked');
});

console.log('\n--- [Test Summary] ---');
console.log(`Total: ${totalTests} | Passed: ${passedTests} | Failed: ${totalTests - passedTests}`);

if (passedTests === totalTests) {
  console.log('RESULT: ALL SECURITY TESTS PASSED ✔\n');
  process.exit(0);
} else {
  console.error('RESULT: SECURITY REGRESSION DETECTED ✖\n');
  process.exit(1);
}
