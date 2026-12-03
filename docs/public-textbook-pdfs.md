# 公开教材 PDF

公开版通过 `manifest.json` 的 `files.textbooks` 读取教材 PDF 索引。索引按真实 `book_id` 绑定来源，不根据教材名称猜测。

## 生成发布包

在已有公开数据包上添加已核对的教材：

```sh
node scripts/export-public-textbooks.mts outputs/pages-release-20261106-pdf outputs/textbook-source-repair/mapping.json
node scripts/sync-public-viewer.mjs outputs/pages-release-20261106-pdf
node scripts/verify-public-artifact.mjs outputs/pages-release-20261106-pdf
```

映射文件必须提供 `book_id`、`pdf`、`pdf_pages` 和 `pdf_sha256`。导出器检查教材是否属于公开目录，并验证原文件摘要和页数。索引只包含公开相对路径，不输出本地路径。

Cloudflare Pages 的单文件上限为 25 MiB。导出器保留小文件原始字节；大文件按页拆分为小于 24 MiB 的 PDF，不重采样图像。所有页码包含封面，阅读器显示整本教材的连续 PDF 页码，按当前页加载对应分段。分段的新窗口链接明确标明其原始页码范围。

本次准备了 12 本教材、2,054 页。分段边界页已与原 PDF 对比渲染，结果一致。未提供映射的教材继续显示缺失提示；本步骤不发布 OCR 正文，也不修改历史知识证据中的页码标注。

发布后检查：从知识出处打开 PDF；在高中数学必修第二册的 PDF 第 36 页点击“下一页”，应显示第 37 / 282 页且正文连续。浏览器返回应恢复原来的知识页。
