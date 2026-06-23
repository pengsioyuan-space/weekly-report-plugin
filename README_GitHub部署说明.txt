# 员工周报汇总助手 - GitHub Pages 版

这是可直接部署到 GitHub Pages 的静态版，不需要 npm、不需要本地 Node 服务。

## 上传文件
把本文件夹内的这些内容上传到 GitHub 仓库根目录：

- index.html
- src/main.js
- src/style.css

## GitHub Pages 设置
进入仓库 Settings → Pages：

- Source: Deploy from a branch
- Branch: main
- Folder: /root

保存后等待 GitHub 生成地址，通常是：

https://你的用户名.github.io/仓库名/

## 飞书自定义插件填写

插件名称：周报汇总助手
服务地址：https://你的用户名.github.io/仓库名/

注意：如果浏览器打开 GitHub Pages 地址能看到界面，但飞书里不能读取表格，请确认是在飞书多维表格的“自定义插件”里打开，不要直接浏览器测试读写。
