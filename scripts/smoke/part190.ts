// smoke パート190（全効果エントリの火入れ＝総当たり）
//
// `npm run coverage:effects` が「**カードデータに書いてあるのに一度も発火していない**」と
// 報告する効果エントリを、まとめて潰すためのドライバ。盤面作りと発火の手順は fireAll.ts。
//
// **1枚ずつ挙動を検証するテストではない**（それは他のパートの仕事）。
// ここが見るのは「どのカードの、どの効果エントリも、**現実的な盤面で例外を出さずに解決しきる**」こと:
//   - 例外が出ない
//   - 選択待ち（pendingChoice）が残らない
//   - カードの総数が変わらない（保存則）
// カバレッジの穴を埋めるついでに、めったに触られないカードのクラッシュを拾う網になる。
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { assert, getCard, viewFor } from "./helpers"
import { parseEffectSections, sectionsOfEffectId } from "../../shared/rules/effectSectionMatch"
import type { CardData, PendingChoice } from "../../server/src/type"
import { CARDS, fireAll, parseShard } from "./fireAll"

const { fired, crashed, crashes } = fireAll({}, parseShard(process.env.SMOKE_SHARD))
for (const c of crashes) assert(false, `火入れで失敗: ${c}`)
assert(crashed === 0, `全カードの火入れが通る（発火${fired}回／失敗${crashed}件）`)

// ── 選ぶ画面で「何の効果か」「どんなカードか」が分からない待ちを数える（docs/design/CARD_PICK.md §4「機械で止めること」） ──
// 基準（data/choice-source-baseline.json）は「カード番号 action」→ 理由。増えたら、効果の番号を待ちに届けるか optionCards を付ける。
// 直せないものだけ、理由を書いて足す
{
    // 2文字以下の名前は、カードと関係のない選択肢の文にも当たる
    const names = [...new Set(CARDS.map((c) => c.name).filter((n) => n.length >= 3))]
    // 系統を選ぶ選択肢（「天魔神皇」など）は、カード名の一部と重なっていてもカード名ではない
    const families = new Set(CARDS.flatMap((c) => c.family))
    const baseline = JSON.parse(readFileSync(join(__dirname, "../../data/choice-source-baseline.json"), "utf8")) as Record<"noSource" | "nameOnly" | "noEffect", Record<string, string>>
    const found = { noSource: new Map<string, string>(), nameOnly: new Map<string, string>(), noEffect: new Map<string, string>() }
    // 発生源のカードの効果を聞いているのではない待ち。カードと案内だけを出す：
    // 異魔神の左右／場を離れるブレイヴを残すか／ほかのカードの効果で出すカードの、合体先と置くコアの数
    const SELF_DEPLOY = new Set(["freeSummonFromHand", "triggerCounterSummon", "onMilledFromDeck", "freeSummonFromHandOnDiscarded", "flashSummonFromHand", "accelUseWhenRevealed"])
    const notEffect = (pc: PendingChoice, card: CardData): boolean =>
        pc.action.type === "attachImajinSlotInternal" ||
        pc.braveKeep !== undefined ||
        (["summonFreeIndexInternal", "revealApplyOne", "summon"].includes(pc.action.type) && !card.effects.some((e) => SELF_DEPLOY.has(e.kind)))
    // 同じ文は1回だけ調べる（カード名7,000件×選択待ちの数だけ回り、part190 が15分かかっていた。2026-12-27）
    const nameHits = new Map<string, string[]>()
    const containsName = (text: string, own: string | undefined): boolean => {
        const hits = nameHits.get(text) ?? names.filter((n) => text.includes(n))
        nameHits.set(text, hits)
        return hits.some((n) => n !== own)
    }
    const nameOf = new Map(CARDS.map((c) => [c.cardId, c.name]))
    let seen = 0
    const misaligned = new Set<string>()
    fireAll({
        setup: (s) => { s.interactiveTargets = true },
        onPending: ({ card, label }, s) => {
            const pc = s.pendingChoice
            // 効果の順番を選ぶ待ちは、発生源が選択肢ごとに違い、triggerOrder.cards で送る
            if (!pc || s.winner || pc.triggerOrder) return
            seen++
            if (pc.optionCards && pc.optionCards.length !== pc.options?.length) misaligned.add(label)
            const key = `${card.cardId} ${pc.action.type}`
            const sent = viewFor(s, { kind: "player", pid: pc.pid }).pendingChoice
            if (sent?.sourceCardId === undefined) found.noSource.set(key, `${label}「${pc.prompt}」`)
            // 2つ以上の効果を持つカードは、どの効果かまで1つに決まること（決まらないと、画面に効果の文が出ない。shared/rules/activeEffect.ts）
            else {
                const source = getCard(sent.sourceCardId)
                if (!notEffect(pc, source) && parseEffectSections(source.effect, { stripReminders: true }).length > 1) {
                    const hits = sectionsOfEffectId(source, sent.effectDefId, { stripReminders: true }).length
                    if (hits !== 1) found.noEffect.set(key, `${label}「${pc.prompt}」（効果の番号 ${sent.effectDefId ?? "なし"}・候補${hits}）`)
                }
            }
            // 発生源のカード自身の名前は、もう「何の効果か」で出ている（「手元の◯◯を破棄してライフを守る」の1択など）
            const own = found.noSource.has(key) ? undefined : nameOf.get(pc.sourceCardId ?? "")
            const bare = pc.options?.find((o, i) => !pc.optionCards?.[i] && !families.has(o) && containsName(own === undefined ? o : o.replaceAll(own, ""), own))
            if (bare !== undefined) found.nameOnly.set(key, `${label}「${bare}」`)
        },
    }, parseShard(process.env.SMOKE_SHARD))
    if (process.env.FIRE_ONLY === undefined) assert(seen > 0, `選択待ちを調べた（${seen}件）`) // 数枚だけ発火させるときは選択待ちが出ないこともある
    assert(misaligned.size === 0, `optionCards は options と同じ数（ずれ: ${[...misaligned].join(" ")}）`)
    for (const [kind, what] of [["noSource", "発生源の分からない選択待ち"], ["nameOnly", "カード名だけの選択肢"], ["noEffect", "どの効果か決まらない選択待ち"]] as const) {
        const added = [...found[kind]].filter(([key]) => !(key in baseline[kind]))
        assert(added.length === 0, `${what}が基準より増えていない${added.map(([key, ex]) => `\n    ${key}：${ex}`).join("")}`)
    }
}
