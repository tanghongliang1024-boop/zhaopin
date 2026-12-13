import {expect, type APIRequestContext, type Page} from '@playwright/test';


const base = 'http://127.0.0.1:8882';
export const password = 'Local-only-graduate-27!';

// The local GoTrue service sends to the fixture SMTP inbox. No production
// address or real inbox is involved, including when verification fails.
export async function confirmAccount(request: APIRequestContext, page: Page, email: string, appRegistration = false) {
  await page.goto(base + (appRegistration ? '/index.html?app_signup=1#my' : '/#positions'));
  if (!appRegistration) await page.locator('#accountEntry').click();
  const dialog = page.locator('#accountDialog');
  if (!appRegistration) await dialog.getByRole('button',{name:'注册',exact:true}).click();
  await dialog.getByLabel('邮箱',{exact:true}).fill(email);
  await dialog.getByLabel('密码',{exact:true}).fill(password);
  await dialog.getByLabel('确认密码',{exact:true}).fill(password);
  await dialog.getByRole('button',{name:'注册账号',exact:true}).click();
  await expect(dialog.locator('[data-status]')).toContainText('需要验证邮箱');
  const link = await localVerificationLink(request, email);
  await page.goto(link);
  await expect.poll(() => page.evaluate(() => (window as any).GaojiuAccount?.user()?.email)).toBe(email);
}

export async function localVerificationLink(request: APIRequestContext, email: string) {
  let link: string | undefined;
  await expect.poll(async () => {
    const response = await request.get('http://127.0.0.1:55464/messages');
    const messages = await response.json() as {recipients: string[]; raw: string}[];
    const mail = messages.find(message => message.recipients.includes(email));
    const decoded = mail?.raw.replace(/=\r\n/g, '').replace(/=3D/g, '=').replace(/&amp;/g, '&');
    link = decoded?.match(/http:\/\/127\.0\.0\.1:8882\/auth\/v1\/verify[^\s"<>]+/)?.[0];
    return Boolean(link);
  }, {message: 'signup must send a usable local verification link'}).toBe(true);
  return link!;
}
