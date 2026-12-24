// ========== 内置 Markdown 解析器（支持代码块和公式）==========
// 使用占位符保护机制，避免正则冲突
// 代码块使用样式化 HTML，公式使用 CodeCogs API 渲染为图片
export function twitterArticleHtml(md) {
  if (!md) return ''

  // 存储需要保护的内容
  const codeBlocks = []
  const inlineCodes = []
  const blockFormulas = []
  const inlineFormulas = []

  let html = md

  // ========== 第一阶段：提取并保护特殊内容 ==========

  // 1. 提取代码块 ```...```
  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (match, lang, code) => {
    const index = codeBlocks.length
    codeBlocks.push({ lang: lang || '', code: code })
    return `__CODE_BLOCK_${index}__`
  })

  // 2. 提取行内代码 `...`
  html = html.replace(/`([^`\n]+)`/g, (match, code) => {
    const index = inlineCodes.length
    inlineCodes.push(code)
    return `__INLINE_CODE_${index}__`
  })

  // 3. 提取块级公式 $$...$$
  html = html.replace(/\$\$([\s\S]+?)\$\$/g, (match, formula) => {
    const index = blockFormulas.length
    blockFormulas.push(formula.trim())
    return `__BLOCK_FORMULA_${index}__`
  })

  // 4. 提取行内公式 $...$
  html = html.replace(/\$([^\$\n]+)\$/g, (match, formula) => {
    const index = inlineFormulas.length
    inlineFormulas.push(formula.trim())
    return `__INLINE_FORMULA_${index}__`
  })

  // ========== 第二阶段：处理标准 Markdown 语法 ==========

  // 处理标题
  html = html.replace(/^#### (.+)$/gm, '<h3>$1</h3>')
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>')
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>')
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>')

  // 处理引用块
  html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>')

  // 处理水平分割线
  // 注意: X Articles 忽略 <hr> 标签，需要通过 Insert > Divider 菜单插入
  // 自动同步无法使用菜单，这里保留 hr 但用户可能需要手动调整
  // 或者可以考虑用视觉分隔符如 --- 文本替代
  html = html.replace(/^---$/gm, '<p>---</p>')
  html = html.replace(/^\*\*\*$/gm, '<p>***</p>')

  // 处理图片
  html = html.replace(
    /!\[([^\]]*)\]\(([^)]+)\)/g,
    '<img src="$2" alt="$1" style="max-width: 100%;" />'
  )

  // 处理链接
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')

  // 处理粗体、斜体、删除线
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  html = html.replace(/~~([^~]+)~~/g, '<s>$1</s>')

  // ========== 第三阶段：恢复保护的内容 ==========

  // 恢复代码块 - X Articles 不支持 <pre><code>，转换为 blockquote
  // 参考 x-article-publisher skill 的实现
  codeBlocks.forEach((block, index) => {
    const escapedCode = block.code
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')

    // 将代码行用 <br> 连接，包装在 blockquote 中
    // X Articles 原生支持 blockquote，这是最可靠的代码块显示方式
    const lines = escapedCode.split('\n').filter(line => line.trim())
    const formattedCode = lines.join('<br>')
    const langPrefix = block.lang ? `<strong>${block.lang}</strong><br>` : ''
    const codeHtml = `<blockquote>${langPrefix}${formattedCode}</blockquote>`

    html = html.replace(`__CODE_BLOCK_${index}__`, codeHtml)
  })

  // 恢复行内代码 - X Articles 对 inline style 支持有限
  // 使用简单的 <code> 标签，依赖平台默认样式
  inlineCodes.forEach((code, index) => {
    const escapedCode = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    // 简化为纯 code 标签，X Articles 会应用默认样式
    const codeHtml = `<code>${escapedCode}</code>`

    html = html.replace(`__INLINE_CODE_${index}__`, codeHtml)
  })

  // 恢复块级公式（使用 CodeCogs API 渲染为图片）
  blockFormulas.forEach((formula, index) => {
    const encodedFormula = encodeURIComponent(formula)
    const formulaHtml = `<div style="text-align: center; margin: 16px 0;"><img src="https://latex.codecogs.com/svg.image?${encodedFormula}" alt="${formula.replace(/"/g, '&quot;')}" style="max-width: 100%;" /></div>`

    html = html.replace(`__BLOCK_FORMULA_${index}__`, formulaHtml)
  })

  // 恢复行内公式
  inlineFormulas.forEach((formula, index) => {
    const encodedFormula = encodeURIComponent(formula)
    const formulaHtml = `<img src="https://latex.codecogs.com/svg.image?${encodedFormula}" alt="${formula.replace(/"/g, '&quot;')}" style="vertical-align: middle;" />`

    html = html.replace(`__INLINE_FORMULA_${index}__`, formulaHtml)
  })

  // ========== 第四阶段：处理列表和段落 ==========

  // 处理无序列表项
  html = html.replace(/^[\*\-\+] (.+)$/gm, '<li>$1</li>')

  // 处理有序列表项
  html = html.replace(/^\d+[\.\)] (.+)$/gm, '<li>$1</li>')

  // 将连续的 <li> 包装成 <ul>
  html = html.replace(/(<li>[\s\S]*?<\/li>\n?)+/g, match => {
    return `<ul>${match}</ul>`
  })

  // 处理段落
  const lines = html.split('\n')
  const result = []
  let paragraphLines = []

  const isBlockElement = line => {
    const trimmed = line.trim()
    return (
      !trimmed ||
      trimmed.startsWith('<h') ||
      trimmed.startsWith('<pre') ||
      trimmed.startsWith('<blockquote') ||
      trimmed.startsWith('<ul') ||
      trimmed.startsWith('<ol') ||
      trimmed.startsWith('<hr') ||
      trimmed.startsWith('<div') ||
      trimmed.startsWith('<li') ||
      trimmed.startsWith('<img') ||
      trimmed.startsWith('</ul') ||
      trimmed.startsWith('</ol')
    )
  }

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      result.push(`<p>${paragraphLines.join('<br />')}</p>`)
      paragraphLines = []
    }
  }

  for (const line of lines) {
    const trimmed = line.trim()

    if (!trimmed) {
      flushParagraph()
      continue
    }

    if (isBlockElement(line)) {
      flushParagraph()
      result.push(trimmed)
    } else {
      paragraphLines.push(trimmed)
    }
  }

  flushParagraph()

  return result.join('\n')
}
