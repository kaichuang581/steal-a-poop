import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Brian, 2026-12-03: "people are having trouble making accounts ... it doesnt let them create one". A bot check's token
// works once, and the form kept a used one: after a taken username Continue stayed switched off for good, and after a
// refused sign-up or log-in every later try was refused too. There is no browser here to run the bot check in, so these
// pin the rules in the form's source; the flows themselves were walked in a browser against stand-ins.
const form = readFileSync('src/skin/onboarding/Onboarding.tsx', 'utf8');
const code = form.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('the sign-up form and its bot check', () => {
  it('every bot check on the form is keyed by the round, so a new round asks it again', () => {
    const checks = code.match(/<Captcha [^>]*\/>/g) ?? [];
    expect(checks).toHaveLength(3); // the email step, the details step, the parent's step
    for (const c of checks) expect(c).toMatch(/key=\{.*\bround\b.*\} onToken=/);
  });

  it('every request ends the round: the used token is dropped and the check is asked again, whether it worked or not', () => {
    const run = code.slice(code.indexOf('const run = async'), code.indexOf('const finish ='));
    const last = run.slice(run.indexOf('finally'));
    expect(last).toMatch(/setCaptcha\(null\)/);
    expect(last).toMatch(/setRound\(\(r\) => r \+ 1\)/);
    // Nothing else may throw the token away early and leave the button waiting for a check that is not asked.
    expect(code.match(/setCaptcha\(null\)/g)).toHaveLength(1);
  });

  it('a step that sends a new account waits for its token: Continue, and the parent\'s button', () => {
    expect(code).toMatch(/const needsCheck = gate === 'profile' && captchaAvailable\(\);/);
    expect(code).toMatch(/const ready = [^;]*\(!needsCheck \|\| !!captcha\);/);
    expect(code).toMatch(/disabled=\{busy \|\| \(needsCheck && !captcha\)\} onClick=\{\(\) => void finish\(true\)\}/);
  });

  it('a link that did not sign this browser in opens the form with what to do next', () => {
    expect(code).toMatch(/if \(prompt && status === 'signedOut' && !open\) openSignInForm\(\);/);
  });
});
