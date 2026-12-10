#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const yes = args.includes("--yes");
const bump = args.find((arg) => !arg.startsWith("--")) ?? "patch";
const packageFiles = ["package.json", "packages/core/package.json", "apps/web/package.json"];

function fail(message) {
    console.error(`release: ${message}`);
    process.exit(1);
}

function run(command, commandArgs, options = {}) {
    return execFileSync(command, commandArgs, { stdio: "inherit", ...options });
}

function capture(command, commandArgs) {
    return execFileSync(command, commandArgs, { encoding: "utf8" }).trim();
}

function nextVersion(current, target) {
    if (/^\d+\.\d+\.\d+$/.test(target)) return target;
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(current);
    if (!match) fail(`current version is not semver: ${current}`);
    let [major, minor, patch] = match.slice(1).map(Number);
    if (target === "major") {
        major += 1;
        minor = 0;
        patch = 0;
    } else if (target === "minor") {
        minor += 1;
        patch = 0;
    } else if (target === "patch") {
        patch += 1;
    } else {
        fail(`unknown bump "${target}" (use patch|minor|major or x.y.z)`);
    }
    return `${major}.${minor}.${patch}`;
}

const packages = packageFiles.map((file) => {
    const path = resolve(file);
    return { file, path, data: JSON.parse(readFileSync(path, "utf8")) };
});
const current = packages[0].data.version;
if (!packages.every((item) => item.data.version === current)) {
    fail(`package versions differ: ${packages.map((item) => `${item.file}=${item.data.version}`).join(", ")}`);
}

const version = nextVersion(current, bump);
const tag = `v${version}`;
const date = new Date().toISOString().slice(0, 10);

if (dryRun) {
    console.log(`release: ${current} -> ${version} (${tag}) on ${date}, no files written`);
    process.exit(0);
}
if (!yes) fail("refusing to modify files without --yes (use --dry-run to preview)");
if (capture("git", ["status", "--porcelain"]) !== "") fail("working tree is not clean");
const branch = capture("git", ["branch", "--show-current"]);
if (branch !== "main") fail(`expected branch main, got ${branch}`);
try {
    capture("git", ["rev-parse", "--verify", `refs/tags/${tag}`]);
    fail(`tag ${tag} already exists`);
} catch {
    // tag 不存在时 rev-parse 会失败，继续
}

for (const item of packages) {
    item.data.version = version;
    writeFileSync(item.path, `${JSON.stringify(item.data, null, 4)}\n`);
}

const changelogPath = resolve("CHANGELOG.md");
const changelog = readFileSync(changelogPath, "utf8");
const heading = "## [Unreleased]";
if (!changelog.includes(heading)) fail("CHANGELOG.md is missing ## [Unreleased]");
writeFileSync(changelogPath, changelog.replace(heading, `${heading}\n\n## [${version}] - ${date}`));

run("pnpm", ["install", "--lockfile-only"]);
for (const script of ["lint", "format:check", "typecheck", "test", "build"]) {
    run("pnpm", [script]);
}

run("git", ["add", ...packageFiles, "pnpm-lock.yaml", "CHANGELOG.md"]);
run("git", ["commit", "-m", `chore(release): ${tag}`]);
run("git", ["tag", "-a", tag, "-m", `Release ${tag}`]);
run("git", ["push", "origin", "HEAD", "--follow-tags"]);
console.log(`release: ${tag} pushed; GitHub Release workflow will publish assets`);
