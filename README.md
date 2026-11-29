# 纹域校核

把三角网格放入纹理方域，同时检查矢量接缝、采样覆盖和单面属性，并把高模细节烘焙成切线空间法线贴图。

## 启动

需要 Node.js 20+ 和 Python 3。无需安装依赖。

```sh
npm run build
npm start
```

在浏览器打开 `http://127.0.0.1:4815`。应用使用原生 HTML、CSS 和 JavaScript，工作过程在本机浏览器完成。

运行规则和支持的输入请见 [产品说明](PROJECT_SPEC.md)。

## 验证

```sh
npm run build
node scripts/verify-coverage.mjs
node scripts/verify-bake.mjs
node scripts/verify-ui.mjs
```

`.project-runtime.json` 记录每个工作流的可复跑命令。
