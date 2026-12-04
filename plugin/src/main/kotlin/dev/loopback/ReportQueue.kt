package dev.loopback

import com.google.gson.Gson
import com.google.gson.JsonParseException
import dev.loopback.api.model.CheckResult
import java.io.IOException
import java.io.UncheckedIOException
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption

/**
 * A passed run waiting to be sent, with the idempotency key of its first attempt and the time zone of the
 * machine at completion. [timeZone] is null in queue files written before it was stored: they fall back
 * to the current zone when sent.
 */
data class PendingReport(
    val lessonId: Int,
    val idempotencyKey: String,
    val result: CheckResult,
    val timeZone: String? = null,
)

/** Reports that could not be sent, kept in a JSON file so they survive an IDE restart. Thread-safe. */
class ReportQueue(
    private val file: Path,
) {
    private val gson = Gson()

    @Synchronized
    fun all(): List<PendingReport> = read()

    @Synchronized
    fun isEmpty(): Boolean = read().isEmpty()

    /** Appends [report] unless a report with the same key is already queued. */
    @Synchronized
    fun add(report: PendingReport) {
        val current = read()
        if (current.none { it.idempotencyKey == report.idempotencyKey }) write(current + report)
    }

    @Synchronized
    fun remove(idempotencyKey: String) {
        val current = read()
        val rest = current.filterNot { it.idempotencyKey == idempotencyKey }
        if (rest.size != current.size) write(rest)
    }

    /** A missing, corrupt or incomplete file reads as an empty queue; an unreadable one throws. */
    private fun read(): List<PendingReport> =
        try {
            if (!Files.exists(file)) {
                emptyList()
            } else {
                gson
                    .fromJson(Files.readString(file), Array<PendingReport>::class.java)
                    ?.filter { it.idempotencyKey != null && it.result != null }
                    .orEmpty()
            }
        } catch (_: JsonParseException) {
            emptyList()
        } catch (e: IOException) {
            // Never read an unreadable file as empty: the next write would destroy the queued reports.
            throw UncheckedIOException(e)
        }

    /** Writes to a temporary file first, so a crash never leaves a half-written queue. */
    private fun write(reports: List<PendingReport>) {
        try {
            Files.createDirectories(file.toAbsolutePath().parent)
            val tmp = file.resolveSibling(file.fileName.toString() + ".tmp")
            Files.writeString(tmp, gson.toJson(reports))
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } catch (e: IOException) {
            throw UncheckedIOException(e)
        }
    }
}
