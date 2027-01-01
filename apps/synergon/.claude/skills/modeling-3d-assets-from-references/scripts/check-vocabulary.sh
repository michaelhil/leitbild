#!/usr/bin/env bash
# check-vocabulary.sh: keeps this Skill general and free of names.
#
#   1. Asset-type vocabulary must not appear in the core files: SKILL.md, CHANGELOG.md,
#      references/*.md and the agent definitions in .claude/agents/. Such words belong in
#      playbooks/. Exemptions: the object-type list in SKILL.md's frontmatter may use the one
#      generic word listed in FRONTMATTER_OK; lines between
#      "<!-- vocab:example -->" and "<!-- /vocab:example -->" are skipped.
#   2. The listed words must not appear in ANY file of the Skill or in the agent definitions. They are
#      never written here: tools/banned.ts reads them from the machine's private list, looks for them
#      and tells a hit by its line in the list, not by the word.
#
# Usage:  bash .claude/skills/modeling-3d-assets-from-references/scripts/check-vocabulary.sh
# Exit:   0 clean (on GitHub, which has no list, part 2 says that it was not checked); 1 hits;
#         2 part 2 could not run: no list on this machine, or no bun.
set -u

SKILL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$SKILL_DIR/../../.." && pwd)"
AGENTS_DIR="$ROOT/.claude/agents"

# Words that mark text as being about one asset type. Extend when a new playbook is added.
WORDS='seat|joystick|pedal|monitor|pod|armrest|backrest|headrest|touchscreen|soundbar|cushion|deck|rig|canopy|desktop|keyboard'
FRONTMATTER_OK='rig'   # allowed only in SKILL.md's frontmatter (the list of object types that trigger the Skill)

case "${1:-}" in
  "") ;;
  -h|--help) sed -n '2,17p' "$0"; exit 0 ;;
  *) echo "unknown argument" >&2; exit 2 ;;
esac

# ---------------------------------------------------------------------------------- 1. vocabulary
core=("$SKILL_DIR/SKILL.md" "$SKILL_DIR/CHANGELOG.md")
for f in "$SKILL_DIR"/references/*.md "$AGENTS_DIR"/asset-*.md "$AGENTS_DIR"/component-modeller.md; do
  [ -f "$f" ] && core+=("$f")
done

vocab_hits=0
for f in "${core[@]}"; do
  [ -f "$f" ] || { echo "MISSING core file: ${f#$ROOT/}"; vocab_hits=$((vocab_hits + 1)); continue; }
  fm=0; case "$f" in */SKILL.md) fm=1 ;; esac
  out="$(awk -v words="$WORDS" -v ok="$FRONTMATTER_OK" -v fm="$fm" -v name="${f#$ROOT/}" '
    BEGIN { all = "(^|[^a-z])(" words ")s?($|[^a-z])"
            n = split(words, w, "|"); rest = ""
            for (i = 1; i <= n; i++) if (w[i] != ok) rest = rest (rest == "" ? "" : "|") w[i]
            lax = "(^|[^a-z])(" rest ")s?($|[^a-z])"; dashes = 0; skip = 0 }
    { line = tolower($0) }
    $0 ~ /^---[[:space:]]*$/ { dashes++ }
    line ~ /<!-- *vocab:example *-->/  { skip = 1 }
    line ~ /<!-- *\/vocab:example *-->/ { skip = 0; next }
    skip { next }
    { re = (fm == 1 && dashes < 2) ? lax : all
      if (line ~ re || line ~ /img_[0-9]/) printf "%s:%d: %s\n", name, NR, $0 }
  ' "$f")"
  if [ -n "$out" ]; then echo "$out"; vocab_hits=$((vocab_hits + $(printf '%s\n' "$out" | wc -l))); fi
done
echo "vocabulary: ${#core[@]} core files scanned, $vocab_hits hit(s)"

# ---------------------------------------------------------------------------------- 2. listed words
command -v bun >/dev/null || { echo "listed words: no bun on this machine; part 2 did not run"; exit 2; }
bun "$ROOT/tools/banned.ts" "$SKILL_DIR" "$AGENTS_DIR"; words=$?

[ "$words" -eq 0 ] && [ "$vocab_hits" -eq 0 ] && { echo "check-vocabulary: clean"; exit 0; }
echo "check-vocabulary: FAILED"
[ "$vocab_hits" -eq 0 ] && [ "$words" -ne 1 ] && exit 2
exit 1
