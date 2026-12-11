# 学生信息背诵助手

在手机浏览器中导入 `.xlsx` 名单，用学生照片练习回忆学籍信息。支持逐项判分和揭晓答案、随机练习、班级筛选、星标、掌握进度、照片墙与名单搜索。

[打开 GitHub Pages 网页](https://chastity57.github.io/students_master/)

## 本机运行

在项目目录使用 Node.js 22.12 或更新版本运行：

```powershell
npm ci
npm run dev
```

打开终端显示的网页地址，选择 Excel 文件。使用同一局域网内的手机测试时，可运行 `npm run dev -- --host 0.0.0.0`，用手机打开终端显示的 Network 地址。

## 构建与部署

```powershell
npm run build
npm run preview
```

将 `dist/` 整个目录部署到静态网站服务。浏览器按照片原地址加载图片，名单、筛选和学习进度保存在当前浏览器中。访问地址（协议、域名和端口）变化时，浏览器会使用另一份本地存储。

## 测试

```powershell
npx playwright install chromium
npm test
```

Windows 上也可通过 `$env:PLAYWRIGHT_CHANNEL = 'msedge'` 使用已安装的 Edge。浏览器测试会在内存中生成虚构名单，并模拟照片请求。
