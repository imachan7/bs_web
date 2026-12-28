// 効果文の見出し（『このスピリットのアタック時』『ブロック時』）と、結果連動型の誘発エントリの heading タグを突き合わせる。
// onBattleWin などは『アタック時』の効果か『バトル時』の効果かがデータの形から分からないため、タグで持つ（HANDOFF §1。#505）。
// ずれは常に0件を保つ（ベースラインを持たない）。新しい弾のデータでタグを書き忘れるとここで落ちる。
import { loadAllCards } from "../data/loadCards"
import { parseEffectSections } from "../shared/rules/effectSectionMatch"

type Heading = "attack" | "block" | "attackOrBlock"
const RESULT_TRIGGERS = new Set(["onBattleWin", "onBattleLose", "onBlocked", "onUnblocked", "onLifeDealt", "onBattleEnd", "onBattleStart"])

// 効果文から機械的に見出しが決まらないエントリを、読んで決めたもの。値は正しいタグ（null＝タグを付けない）
const VERIFIED: Record<string, Heading | null> = {
    "BS14-033-e1": null, // 『バトル時』の「バトルしている相手のスピリットを破壊したとき」（同じ本文が『アタック時』にもある）
    "BS14-033-e2": "attack",
    "BS23-043-e4": "attack", // 与える効果の“”の中に見出しがある（自身への付与のエントリ）
    "BS29-056-e2": "attack", // 『このアルティメットの合体アタック時』の onBattleLose。本文の「破壊されたとき」は triggersOf が onBattleWin にしか当てないため読んで登録
    "BS30-062-e2": "attack", // 『このスピリット/アルティメットの合体アタック時』の onBlocked。本文は「ブロックしたスピリット/アルティメットは…」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "BS35-009-e2": "attack", // 『このスピリットのアタック時』の onBattleEnd。本文は「バトルの終了時」で triggersOf の「バトル終了時」に当たらないため読んで登録
    "BS38-CP01-e3": "attack", // 【左合体中/右合体中】『このスピリットのアタック時』の下の【ダブルドライブ】onBattleEnd。本文は「バトル終了後」で triggersOf の「バトル終了時」に当たらないため読んで登録
    "BS37-032-e2": "attackOrBlock", // 【合体時】Lv2『このスピリットのアタック/ブロック時』の onBattleStart。本文に triggersOf の言い回しが無いため読んで登録
    "CB02-X07-e3": "attack", // Lv3『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手のスピリット1体を破壊する」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "SD43-X01-e2": "attack", // Lv1-3『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手の対象1体を破壊する」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "BS46-030-e2": "attack", // Lv2『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手のスピリット/アルティメットを破壊できる」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "BS47-014-e3": "attack", // Lv2-3『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手のスピリット/アルティメットを破壊できる」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "BSC33-051-e2a": "attack", // 【合体中】『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手のスピリットをデッキの下に戻す」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "SJ18-02-e3": "attack", // Lv2-3『このスピリットのアタック時』の onBattleEnd。本文は「ブロックされたバトルの終了時」で triggersOf に当たらないため読んで登録
    "CB06-037-e2": "attackOrBlock", // Lv2･Lv3『このスピリットのアタック/ブロック時』の onBlocked。本文は「このスピリットとバトルしているコスト6以下の相手のスピリット1体を破壊する」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "SJ18-01-e4": "attack", // Lv2･Lv3『このスピリットのアタック時』の onBattleEnd。本文は「ブロックされたバトルの終了時」で triggersOf の「バトル終了時」に当たらないため読んで登録
    "SJ18-08-e4": "attack", // Lv2･Lv3『このスピリットのアタック時』の onBattleEnd。本文は「ブロックされたバトルの終了時」で triggersOf の「バトル終了時」に当たらないため読んで登録
    "SD52-X01-e3": "attack", // Lv2･Lv3『このスピリットのアタック時』の onBlocked。本文は「ブロックした相手のスピリットをデッキの下に戻す。その後、ターンに1回、このスピリットは回復できる」で triggersOf の「ブロックされたとき」に当たらないため読んで登録
    "SD49-X01-e3": "attack", // Lv2･Lv3『このスピリットのアタック時』の onBattleWin。本文は「相手のスピリット/アルティメットを破壊したとき」で triggersOf の「BPを比べ…破壊したとき」に当たらないため読んで登録
    "SD53-X01-e2b": "attack", // Lv1･Lv2･Lv3【トランザム】『このスピリットのアタック時』の「この効果はアタック終了時にも発揮できる」（onBattleEnd）。本文に「バトル終了時」が無いため読んで登録
}

function headingKind(text: string): Heading | "other" {
    const a = text.includes("アタック")
    const b = text.includes("ブロック")
    return a && b ? "attackOrBlock" : a ? "attack" : b ? "block" : "other"
}

// shared/rules/effectSectionMatch.ts の parseEffectSections で効果文を節に分け、
// 『…』の無い追補節（【連鎖：…】等）は直前の『…』見出しの本文に続ける
function blocks(effect: string): { heading: Heading | "other"; body: string }[] {
    const out: { heading: Heading | "other"; body: string }[] = []
    for (const s of parseEffectSections(effect)) {
        const heads = [...s.heading.matchAll(/『([^』]*)』/g)].map((m) => m[1]!)
        if (heads.length > 0) out.push({ heading: headingKind(heads.join(" ")), body: s.body })
        else if (out.length > 0) out[out.length - 1]!.body += "\n" + s.lines.join("\n")
    }
    return out
}

// 本文の条件から、どの誘発として書かれるかを推す
function triggersOf(body: string): Set<string> {
    const s = new Set<string>()
    if (body.includes("ブロックされなかったとき")) s.add("onUnblocked")
    if (/ブロックされたとき|ブロック(を)?宣言したとき/.test(body)) s.add("onBlocked")
    if (body.includes("ライフを減らしたとき")) s.add("onLifeDealt")
    if (/BPを比べ.*?破壊(した|された)?とき|バトルしている相手のスピリットを破壊したとき/.test(body)) s.add("onBattleWin")
    if (body.includes("バトル終了時")) s.add("onBattleEnd")
    return s
}

const problems: string[] = []
for (const card of loadAllCards()) {
    const bl = blocks(card.effect ?? "")
    for (const e of card.effects) {
        if (e.kind !== "triggered" || !RESULT_TRIGGERS.has(e.trigger)) continue
        const actual = e.heading ?? null
        let expected: Heading | null
        if (e.id in VERIFIED) expected = VERIFIED[e.id]!
        else {
            const kinds = new Set(bl.filter((b) => triggersOf(b.body).has(e.trigger)).map((b) => b.heading))
            if (kinds.size === 0) {
                // 本文から当たりが付かない：タグを付けていなければ『バトル時』等として扱う。付けていれば VERIFIED へ
                if (actual !== null) problems.push(`${e.id}：heading "${actual}" が付いているが効果文から確かめられない（読んで VERIFIED に登録する）`)
                continue
            }
            if (kinds.size > 1) {
                problems.push(`${e.id}：効果文の見出しが1つに決まらない（${[...kinds].join("／")}）。読んで VERIFIED に登録する`)
                continue
            }
            const k = [...kinds][0]!
            expected = k === "other" ? null : k
        }
        if (actual !== expected) problems.push(`${e.id}（${card.name}）：効果文の見出しは ${expected ?? "タグなし"}、データは ${actual ?? "タグなし"}`)
    }
}

if (problems.length > 0) {
    for (const p of problems) console.log(`  ❌ ${p}`)
    console.log(`見出しのタグのずれ ${problems.length}件`)
    process.exit(1)
}
console.log("見出しのタグは効果文と一致しています ✅")
