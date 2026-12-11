import { expect, test } from '@playwright/test';
import * as XLSX from 'xlsx';
import { headers } from '../src/model.js';

const row = (index, group = '计算机科学与技术264班') => [index, `虚构学生${index}`, '男', '示例学院', '计算机科学与技术', group, '2026', '本科生', '汉族', '群众', '江西省', '', '', '是', '查看照片'];

function fixture({ changed = null, invalid = '', extraClass = false } = {}) {
  const records = Array.from({ length: 8 }, (_, index) => row(index + 1));
  if (changed) records[0][1] = changed;
  if (extraClass) records.push(row(9, '计算机科学与技术265班'));
  const sheet = XLSX.utils.aoa_to_sheet([[...headers], ...records]);
  records.forEach((_, index) => {
    sheet[`A${index + 2}`].z = '0000';
    sheet[`O${index + 2}`].l = { Target: `https://photos.example.test/photo?id=${index + 1}&size=card` };
  });
  if (invalid === 'missing') delete sheet.I1;
  if (invalid === 'extra') XLSX.utils.sheet_add_aoa(sheet, [['额外数据']], { origin: 'P3' });
  if (invalid === 'duplicate') sheet.A4.v = 1;
  if (invalid === 'photo') sheet.O3.l.Target = 'mailto:nobody@example.test';
  if (invalid === 'only') sheet['!ref'] = 'A1:O1';
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([]), 'Empty');
  XLSX.utils.book_append_sheet(workbook, sheet, 'Sheet1');
  return { name: 'fictional.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) };
}

const upload = (page, options) => page.locator('input[type=file]').setInputFiles(fixture(options));
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function mockPhotos(page) {
  await page.route('https://photos.example.test/**', (route) => route.request().url().includes('id=1&')
    ? route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=', 'base64') })
    : route.abort());
}

test.beforeEach(async ({ page }) => {
  await mockPhotos(page);
  await page.goto('/');
});

test('背诵、判分、揭晓、进度和本地恢复', async ({ page }) => {
  await upload(page);
  await expect(page.getByText('计算机科学与技术264班 · 共 8 人')).toBeVisible();
  await expect(page.locator('.position')).toHaveText('1 / 8');
  await expect(page.getByText('未提供', { exact: true })).toHaveCount(2);
  await button(page, '遮住照片').click();
  await expect(page.getByText('照片已遮住')).toBeVisible();
  await button(page, '显示照片').click();
  await expect(page.getByAltText('当前学生的学籍照片')).toHaveAttribute('src', 'https://photos.example.test/photo?id=1&size=card');
  await page.getByLabel('学号', { exact: true }).fill(' ０００１ ');
  await page.getByLabel('姓名', { exact: true }).fill('错误的姓名');
  await button(page, '检查填写').click();
  await expect(page.getByText('答对 1 / 12 项')).toBeVisible();
  await expect(page.getByText('× 错误', { exact: true })).toBeVisible();
  await expect(page.getByText('未作答', { exact: true })).toHaveCount(10);
  await button(page, '姓名 · 查看答案').click();
  await expect(page.locator('.standard')).toHaveCount(1);
  await button(page, '显示答案').click();
  await expect(page.locator('.standard')).toHaveCount(12);
  await expect(page.getByLabel('姓名', { exact: true })).toHaveValue('错误的姓名');
  await button(page, '标记').click();
  await expect(page.locator('.mastered-chip')).toHaveText('已掌握 0');
  await button(page, '标为已掌握').click();
  await button(page, '进度').click();
  await expect(page.locator('.stat').allTextContents()).resolves.toEqual(['总人数8', '已掌握1', '未掌握7', '已标记1', '掌握率12.5%']);
  await button(page, '继续背未掌握').click();
  await expect(page.locator('.position')).toHaveText('1 / 7');
  await expect(page.getByText('照片暂时无法加载')).toBeVisible();
  await button(page, '重试').click();
  await expect(page.getByText('照片暂时无法加载')).toBeVisible();
  await button(page, '下一个').click();
  await page.reload();
  await expect(page.locator('.position')).toHaveText('2 / 7');
});

test('导入失败或取消时保留原名单，确认后保留相同学号的状态', async ({ page }) => {
  await upload(page);
  await button(page, '标记').click();
  await button(page, '标为已掌握').click();
  await button(page, '下一个').click();
  for (const [invalid, message] of [ ['missing', /第 1 行缺少『民族』/], ['extra', /第 3 行 P 列有额外数据/], ['duplicate', /第 4 行.*第 2 行重复/], ['photo', /第 3 行『学籍照片』/], ['only', /只有表头/] ]) {
    await button(page, '名单').click();
    await button(page, '更换名单').click();
    await upload(page, { invalid });
    await expect(page.getByRole('alert')).toHaveText(message);
    await button(page, '取消更换').click();
    await button(page, '背诵').click();
    await expect(page.locator('.position')).toHaveText('2 / 8');
    await expect(page.locator('.mastered-chip')).toHaveText('已掌握 1');
  }
  await button(page, '名单').click();
  await button(page, '更换名单').click();
  await upload(page, { extraClass: true });
  await expect(page.getByRole('status')).toContainText('9 人 · 2 个班级');
  await button(page, '取消更换').click();
  await expect(button(page, '265班')).toHaveCount(0);
  await button(page, '更换名单').click();
  await upload(page, { extraClass: true });
  await button(page, '确认替换').click();
  await expect(button(page, '已标记')).toBeVisible();
  await expect(button(page, '撤销掌握')).toBeVisible();
  await button(page, '265班').click();
  await button(page, '仅未掌握').click();
  await expect(page.locator('.position')).toHaveText('1 / 1');
  await expect(button(page, '上一个')).toBeDisabled();
  await expect(button(page, '下一个')).toBeDisabled();
  await button(page, '标为已掌握').click();
  await expect(page.getByText('当前范围已全部掌握')).toBeVisible();
  await button(page, '查看全部学生').click();
  await expect(page.locator('.position')).toHaveText('1 / 1');
  await button(page, '全部').click();
  await expect(page.locator('.position')).toHaveText('1 / 9');
});

test('随机队列无重复，照片墙和搜索可定位同一张卡', async ({ page }) => {
  await upload(page);
  await button(page, '随机').click();
  const cards = [];
  const currentUrl = async () => (await page.evaluate(() => {
    const { queue, position } = JSON.parse(localStorage.getItem('student-recall-v1'));
    return queue[position];
  }));
  for (let index = 1; index <= 8; index++) {
    await expect(page.locator('.position')).toHaveText(`${index} / 8`);
    cards.push(await currentUrl());
    if (index < 8) await button(page, '下一个').click();
  }
  expect(new Set(cards).size).toBe(8);
  await button(page, '上一个').click();
  await expect(page.locator('.position')).toHaveText('7 / 8');
  expect(await currentUrl()).toBe(cards[6]);
  await button(page, '随机').click();
  await expect(page.locator('.position')).toHaveText(`${Number(cards[6])} / 8`);
  await button(page, '照片墙').click();
  await button(page, '虚构学生3 · 打开背诵卡').click();
  await expect(page.locator('.position')).toHaveText('3 / 8');
  await button(page, '名单').click();
  await page.getByRole('searchbox').fill('0003');
  await page.locator('.list-row').click();
  await expect(page.locator('.position')).toHaveText('3 / 8');
  await page.reload();
  await expect(page.locator('.position')).toHaveText('3 / 8');
});
