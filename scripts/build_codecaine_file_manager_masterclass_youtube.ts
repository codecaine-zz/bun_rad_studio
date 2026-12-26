#!/usr/bin/env bun
/**
 * Codecaine File Manager v1.6.16 — Complete macOS Visual Master Class YouTube Builder (Holiday Edition)
 *
 * 100% brand-new live macOS recordings & freshly synthesized AI Russell narration.
 * ZERO old video clips or cached assets reused.
 *
 * Usage:
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts list
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts audio [ids...]
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts record [ids...] [--workers 4]
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts build
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts verify
 *   bun scripts/build_codecaine_file_manager_masterclass_youtube.ts all [--workers 4]
 */
import { runMasterClassCli } from "./lib/cfm_masterclass_engine";
import { chaptersPart1 } from "./lib/cfm_masterclass_chapters_part1";
import { chaptersPart2 } from "./lib/cfm_masterclass_chapters_part2";
import { chaptersPart3 } from "./lib/cfm_masterclass_chapters_part3";

const allChapters = [...chaptersPart1, ...chaptersPart2, ...chaptersPart3];

await runMasterClassCli(allChapters, process.argv.slice(2));
process.exit(0);
