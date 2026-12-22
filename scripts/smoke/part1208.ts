// smoke パート1208（BS26 u01：whenSummoned（召喚時と同じ列）・手札破棄で対象を受けないのターン1回／合体中欄・プレイヤー制約の whileEntry）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { handCardBanned } from "../../shared/rules/constraints"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const GLORIA = "BS26-036" // 妖精将グロリア（黄・コスト6）：光導で召喚時に自分のトラッシュのマジック2枚を手札へ
const SIGFES = "BS26-029" // 白騎将シグフェズル（白）：合体中のターン1回の無効
const EDWARD = "BS26-045" // 海賊将エドワード（青）：合体アタック時の色指定の使用禁止
const BINDING = "BS01-134" // バインディングソーン（フラッシュ：相手のスピリット1体を疲労）
const VAN = "BS01-002"
const LIGHT = "TEST-U01-LIGHT"
const LIGHT_FX = "TEST-U01-LIGHT-FX"
const SOUL = "TEST-U01-SOUL"
const bravebase = { ...getCard("BS26-063"), effects: [] }
CARD_DB.set(LIGHT, { ...bravebase, cardId: LIGHT, name: "光導の効果無しブレイヴ", family: ["光導"] } as never)
CARD_DB.set(SOUL, { ...bravebase, cardId: SOUL, name: "星魂の効果無しブレイヴ", family: ["星魂"] } as never)
CARD_DB.set(LIGHT_FX, {
    ...bravebase,
    cardId: LIGHT_FX,
    name: "召喚時にドローする光導ブレイヴ",
    family: ["光導"],
    effects: [{ id: `${LIGHT_FX}-e1`, kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
} as never)
assert(getCard(GLORIA).name === "妖精将グロリア" && getCard(SIGFES).name === "白騎将シグフェズル" && getCard(EDWARD).name === "海賊将エドワード", "カードの確認")
assert(getCard(BINDING).name === "バインディングソーン" && getCard(BINDING).type === "magic", "BINDING の確認")

const ignore = /.*/
// 選択待ちには「する」側で答える。通った選択の種類を返す
function answers(t: ScenarioCtx): string[] {
    const seen: string[] = []
    for (let i = 0; i < 30 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        seen.push(`${pc.kind}:${pc.prompt}`)
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
    return seen
}

const magicInHand = (t: ScenarioCtx): number => t.state.players[t.me].hand.filter((id) => getCard(id).type === "magic").length

for (const [brave, expected] of [[LIGHT, 2], [SOUL, 0]] as const) {
    console.log(`=== whenSummoned：${brave === LIGHT ? "光導のブレイヴなら" : "星魂だけのブレイヴなら発揮しない"}トラッシュのマジック2枚を手札に戻す ===`)
    scenario({
        name: `u01-when-${brave}`,
        start: { turn: "me", phase: "main", interactive: true, me: { hand: [GLORIA, brave], trash: [BINDING, BINDING, BINDING] }, opp: {} },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0 })
            answers(t)
            assert(t.state.players[t.me].field.combinedBraves.length + t.state.players[t.me].field.spirits.length >= 2 || brave === SOUL, "ブレイヴが召喚されている")
            assert(magicInHand(t) === expected, `手札のマジックの枚数 ${magicInHand(t)}`)
        },
        expect: [],
        ignore,
    })
}

console.log("=== whenSummoned：ブレイヴの『召喚時』と同じ列に並び、順番を聞かれる ===")
scenario({
    name: "u01-when-order",
    start: { turn: "me", phase: "main", interactive: true, me: { hand: [GLORIA, LIGHT_FX], trash: [BINDING, BINDING] }, opp: {} },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        const seen = answers(t)
        assert(seen.some((s) => s.includes("同時に発揮する効果があります")), `解決順を聞かれた：${seen.join(" / ")}`)
        assert(magicInHand(t) === 2, "マジックが戻った")
    },
    expect: [],
    ignore,
})

for (const combined of [true, false]) {
    for (const second of combined ? [false, true] : [false]) {
        console.log(`=== 029-3：${combined ? (second ? "同じターンの2回目は使えない" : "合体中は手札1枚を破棄して効果を受けない") : "合体していなければ使えない"} ===`)
        scenario({
            name: `u01-029-3-${combined}-${second}`,
            start: {
                turn: "opp",
                phase: "attack",
                interactive: true,
                me: { spirits: [{ card: SIGFES, label: "壁", cores: 3, ...(combined ? { brave: { card: LIGHT } } : {}) }], hand: [VAN, VAN, VAN] },
                opp: { hand: [BINDING, BINDING], spirits: [{ card: VAN, label: "相手ス" }] },
            },
            steps(t) {
                const target = t.inst("壁")
                t.act("opp", { type: "attack", instanceId: t.id("相手ス") })
                const cast = (): string[] => {
                    if (t.state.priorityPlayer !== t.opp) t.act(t.state.priorityPlayer === t.me ? "me" : "opp", { type: "pass" })
                    t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
                    return answers(t)
                }
                cast()
                if (combined) {
                    assert(!target.isRested, "1回目：手札を破棄して疲労しない")
                    assert(t.state.players[t.me].hand.length === 2, `手札1枚を破棄した ${t.state.players[t.me].hand.length}`)
                    if (second) {
                        cast()
                        assert(target.isRested, "2回目：使えず疲労する")
                        assert(t.state.players[t.me].hand.length === 2, "2回目は破棄しない")
                    }
                } else {
                    assert(target.isRested && t.state.players[t.me].hand.length === 3, "合体していなければ効果を受ける")
                }
            },
            expect: [],
            ignore,
        })
    }
}

for (const lv of [2, 1]) {
    console.log(`=== 045-2：合体アタックで破棄した色の手札を使えない（Lv${lv}${lv === 1 ? "に下がったら使える" : ""}） ===`)
    scenario({
        name: `u01-045-2-${lv}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: EDWARD, label: "攻撃役", cores: 3, brave: { card: LIGHT } }] },
            opp: { hand: [BINDING], deck: [BINDING, VAN, VAN] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
                        assert(handCardBanned(t.state, t.opp, BINDING) !== null, "同じ色の手札は使えない")
            if (lv === 1) {
                t.inst("攻撃役").cores = 1
                assert(handCardBanned(t.state, t.opp, BINDING) === null, "Lv1 に下がったら使える")
            }
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1208）")
