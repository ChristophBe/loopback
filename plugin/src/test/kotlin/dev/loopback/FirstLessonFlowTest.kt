package dev.loopback

import java.nio.file.Files
import java.nio.file.Path
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

class FirstLessonFlowTest {
    private class MemoryStore(
        override var folder: String? = null,
        override var language: String? = null,
    ) : FolderStore

    @Test
    fun installsTheTemplateIntoTheChosenFolderAndRemembersIt() {
        val dir = Files.createTempDirectory("loopback-first")
        val store = MemoryStore()
        val outcome = FirstLessonFlow(store, { dir }).folderFor("go")
        assertEquals(FolderOutcome.Ready(dir), outcome)
        assertTrue(Files.isRegularFile(dir.resolve("go.mod")))
        assertEquals(dir.toString(), store.folder)
    }

    @Test
    fun installsTheRustTemplateForARustCourse() {
        val dir = Files.createTempDirectory("loopback-first-rust")
        FirstLessonFlow(MemoryStore(), { dir }).folderFor("rust")
        assertTrue(Files.isRegularFile(dir.resolve("Cargo.toml")))
    }

    @Test
    fun cancellingWritesNothingAndRemembersNothing() {
        val store = MemoryStore()
        var installed = false
        val flow =
            FirstLessonFlow(store, { null }, { _, _ ->
                installed = true
                InstallResult.Installed(0)
            })
        assertEquals(FolderOutcome.Cancelled, flow.folderFor("go"))
        assertTrue(!installed)
        assertNull(store.folder)
    }

    @Test
    fun refusesAFolderWithFilesWithAMessageAndKeepsAskingNextTime() {
        val dir = Files.createTempDirectory("loopback-busy-flow")
        Files.writeString(dir.resolve("keep.txt"), "mine")
        val store = MemoryStore()
        val outcome = FirstLessonFlow(store, { dir }).folderFor("go")
        assertIs<FolderOutcome.Refused>(outcome)
        assertTrue(outcome.message.contains("not empty"))
        assertEquals("mine", Files.readString(dir.resolve("keep.txt")))
        assertNull(store.folder)
    }

    @Test
    fun laterLessonsReuseTheChosenFolderWithoutAsking() {
        val dir = Files.createTempDirectory("loopback-later")
        val store = MemoryStore(dir.toString(), "go")
        var asked = false
        val flow =
            FirstLessonFlow(store, {
                asked = true
                null
            })
        assertEquals(FolderOutcome.Ready(dir), flow.folderFor("go"))
        assertTrue(!asked)
    }

    @Test
    fun asksAgainWhenTheChosenFolderIsGone() {
        val gone: Path = Files.createTempDirectory("loopback-gone").also { Files.delete(it) }
        val fresh = Files.createTempDirectory("loopback-fresh")
        val store = MemoryStore(gone.toString(), "rust")
        assertEquals(FolderOutcome.Ready(fresh), FirstLessonFlow(store, { fresh }).folderFor("rust"))
        assertEquals(fresh.toString(), store.folder)
    }

    @Test
    fun asksAgainForACourseInAnotherLanguage() {
        val go = Files.createTempDirectory("loopback-go-old")
        val rust = Files.createTempDirectory("loopback-rust-new")
        val store = MemoryStore(go.toString(), "go")
        assertEquals(FolderOutcome.Ready(rust), FirstLessonFlow(store, { rust }).folderFor("rust"))
        assertTrue(Files.isRegularFile(rust.resolve("Cargo.toml")))
        assertEquals("rust", store.language)
    }
}
