package dev.loopback

import dev.loopback.api.model.Lesson
import org.intellij.markdown.MarkdownElementTypes
import org.intellij.markdown.MarkdownTokenTypes
import org.intellij.markdown.ast.ASTNode
import org.intellij.markdown.flavours.gfm.GFMFlavourDescriptor
import org.intellij.markdown.html.GeneratingProvider
import org.intellij.markdown.html.HtmlGenerator
import org.intellij.markdown.parser.LinkMap
import org.intellij.markdown.parser.MarkdownParser

/** Converts a lesson to the HTML shown in the tool window, styled with the brand tokens. */
object LessonHtml {
    private val flavour = GFMFlavourDescriptor()

    fun render(
        lesson: Lesson,
        isDark: Boolean,
        feedback: Feedback? = null,
    ): String {
        // After a run the feedback decides which hints the learner sees: none when the checks pass.
        val hints =
            (feedback?.generalHints ?: lesson.hints).joinToString("") {
                "<div class=\"hint\"><div><b>! hint</b></div>${markdown(it)}</div>"
            }
        val meta = "lesson ${"%02d".format(lesson.order)} · ${lesson.minutes} min · ${lesson.xp} xp"
        val title = escape(lesson.title)
        val checks = feedback?.let(CheckResultHtml::render).orEmpty()
        return page(
            isDark,
            "<div class=\"label\">$meta</div><h1>$title</h1>${markdown(lesson.body)}$hints$checks",
        )
    }

    /** A page with one short status line, for loading and failure states. */
    fun message(
        text: String,
        isDark: Boolean,
    ): String = page(isDark, "<p class=\"muted\">$ ${escape(text)}</p>")

    /**
     * Converts Markdown to an HTML fragment.
     * Raw HTML and images are shown as text, so the pane never loads a URL.
     */
    fun markdown(source: String): String {
        val tree = MarkdownParser(flavour).buildMarkdownTreeFromString(source)
        val providers =
            flavour.createHtmlGeneratingProviders(LinkMap.buildLinkMap(tree, source), null) +
                mapOf(
                    MarkdownElementTypes.CODE_FENCE to CodeBlockProvider(source),
                    MarkdownElementTypes.CODE_BLOCK to CodeBlockProvider(source),
                    MarkdownElementTypes.HTML_BLOCK to RawHtmlProvider,
                    MarkdownTokenTypes.HTML_TAG to RawHtmlProvider,
                    MarkdownElementTypes.IMAGE to RawHtmlProvider,
                )
        return HtmlGenerator(source, tree, providers, false).generateHtml()
    }

    fun escape(text: String): String =
        text
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")

    internal fun page(
        isDark: Boolean,
        body: String,
    ): String = "<html><head><style>${css(BrandTokens.palette(isDark))}</style></head><body>$body</body></html>"

    /** A code block as a two-column table: line numbers in the gutter, source on surface-1. */
    internal fun codeBlock(lines: List<String>): String {
        val rows =
            lines.mapIndexed { index, line ->
                val src = escape(line.replace("\t", "    ")).replace(" ", "&nbsp;").ifEmpty { "&nbsp;" }
                "<tr><td class=\"no\">${index + 1}</td><td class=\"src\">$src</td></tr>"
            }
        return "<table class=\"code\" cellspacing=\"0\" cellpadding=\"0\">${rows.joinToString("")}</table>"
    }

    private class CodeBlockProvider(
        private val source: String,
    ) : GeneratingProvider {
        override fun processNode(
            visitor: HtmlGenerator.HtmlGeneratingVisitor,
            text: String,
            node: ASTNode,
        ) {
            visitor.consumeHtml(codeBlock(codeLines(node)))
        }

        private fun stripIndent(line: String): String = line.removePrefix("    ").removePrefix("\t")

        private fun codeLines(node: ASTNode): List<String> {
            val raw = source.substring(node.startOffset, node.endOffset).trimEnd('\n')
            val lines = raw.lines()
            if (node.type != MarkdownElementTypes.CODE_FENCE) {
                return lines.map(::stripIndent)
            }
            val body = lines.drop(1)
            return if (body.lastOrNull()?.trimStart()?.let { it.startsWith("```") || it.startsWith("~~~") } == true) {
                body.dropLast(1)
            } else {
                body
            }
        }
    }

    private object RawHtmlProvider : GeneratingProvider {
        override fun processNode(
            visitor: HtmlGenerator.HtmlGeneratingVisitor,
            text: String,
            node: ASTNode,
        ) {
            visitor.consumeHtml(escape(text.substring(node.startOffset, node.endOffset)))
        }
    }

    internal fun css(p: BrandPalette): String =
        """
        body { font-family: '${BrandTokens.FONT_MONO}', monospace; font-size: ${BrandTokens.BODY_SIZE}px;
               color: ${p.ink}; background-color: ${p.surface0}; margin: ${BrandTokens.SPACE_4}px; }
        h1 { font-size: ${BrandTokens.TITLE_SIZE}px; font-weight: bold; margin-top: ${BrandTokens.SPACE_2}px; }
        h2 { font-size: ${BrandTokens.HEADING_SIZE}px; font-weight: bold; margin-top: ${BrandTokens.SPACE_6}px; }
        h3, h4 { font-size: ${BrandTokens.SUBHEADING_SIZE}px; font-weight: bold; margin-top: ${BrandTokens.SPACE_4}px; }
        p, li { margin-top: ${BrandTokens.SPACE_2}px; }
        a { color: ${p.accent}; }
        code { font-family: '${BrandTokens.FONT_MONO}', monospace; font-size: ${BrandTokens.CODE_SIZE}px;
               background-color: ${p.surface1}; color: ${p.ink}; }
        .label { font-size: ${BrandTokens.LABEL_SIZE}px; color: ${p.inkMuted}; }
        .muted { color: ${p.inkMuted}; }
        table.code { background-color: ${p.surface1}; margin-top: ${BrandTokens.SPACE_3}px;
                     margin-bottom: ${BrandTokens.SPACE_3}px; width: 100%; }
        td.no { font-size: ${BrandTokens.GUTTER_SIZE}px; color: ${p.inkMuted}; text-align: right;
                padding-left: ${BrandTokens.SPACE_2}px; padding-right: ${BrandTokens.SPACE_3}px;
                background-color: ${p.surface1}; }
        td.src { font-family: '${BrandTokens.FONT_MONO}', monospace; font-size: ${BrandTokens.CODE_SIZE}px;
                 color: ${p.ink}; background-color: ${p.surface1}; padding-right: ${BrandTokens.SPACE_4}px; }
        .hint { background-color: ${p.warnSubtle}; color: ${p.ink}; margin-top: ${BrandTokens.SPACE_3}px;
                padding: ${BrandTokens.SPACE_2}px; }
        .hint b { color: ${p.warn}; }
        ${CheckResultHtml.css(p)}
        """.trimIndent()
}
