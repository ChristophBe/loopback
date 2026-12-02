package dev.loopback

/** The colors of one brand theme as `#rrggbb` strings, mirroring `brand/tokens.json`. */
data class BrandPalette(
    val surface0: String,
    val surface1: String,
    val surface2: String,
    val line: String,
    val ink: String,
    val inkMuted: String,
    val accent: String,
    val failSubtle: String,
    val fail: String,
    val warn: String,
    val warnSubtle: String,
    val synKeyword: String,
    val synString: String,
    val synFunction: String,
    val synNumber: String,
    val synComment: String,
)

/** Brand constants from `brand/tokens.json`. BrandTokensTest fails when they drift from the file. */
object BrandTokens {
    val dark =
        BrandPalette(
            surface0 = "#1c1d20",
            surface1 = "#232427",
            surface2 = "#2b2d31",
            line = "#35373c",
            ink = "#d3d6db",
            inkMuted = "#9a9fa8",
            accent = "#6fb0e0",
            failSubtle = "#3a2a25",
            fail = "#e8946a",
            warn = "#c9a85c",
            warnSubtle = "#34301f",
            synKeyword = "#a99bd6",
            synString = "#9fbf8a",
            synFunction = "#7fb0d8",
            synNumber = "#d1a67a",
            synComment = "#8f949e",
        )

    val light =
        BrandPalette(
            surface0 = "#f7f8fa",
            surface1 = "#ffffff",
            surface2 = "#ebedf0",
            line = "#dcdfe4",
            ink = "#1f2328",
            inkMuted = "#565c66",
            accent = "#2a66a4",
            failSubtle = "#f8e9e2",
            fail = "#a8502a",
            warn = "#766019",
            warnSubtle = "#f4efdc",
            synKeyword = "#7650b0",
            synString = "#3f7a3a",
            synFunction = "#2a66a4",
            synNumber = "#8a5a24",
            synComment = "#6b7078",
        )

    fun palette(isDark: Boolean): BrandPalette = if (isDark) dark else light

    const val FONT_MONO = "JetBrains Mono"

    // Type styles in px, from the `type` section.
    const val TITLE_SIZE = 32
    const val HEADING_SIZE = 20
    const val SUBHEADING_SIZE = 16
    const val BODY_SIZE = 15
    const val LABEL_SIZE = 12
    const val CODE_SIZE = 13
    const val GUTTER_SIZE = 12

    // Spacing in px, from the `spacing` section.
    const val SPACE_1 = 4
    const val SPACE_2 = 8
    const val SPACE_3 = 12
    const val SPACE_4 = 16
    const val SPACE_6 = 24
}
