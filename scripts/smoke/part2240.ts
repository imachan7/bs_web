// smoke パート2240（CB12-008 ズ・グムン・バ／CB12-018 仮面ライダー001 と部品2つ）
import { readFileSync } from "node:fs"
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { isDestroyWaiting } from "../../shared/rules/waiting"
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"

const ZU_GUMUN_BA = "CB12-008" // ズ・グムン・バ（紫・スピリット・コスト3・夜族）
const ZERO_ZERO_ONE = "CB12-018" // 仮面ライダー001（紫/緑・スピリット・コスト4・仮面）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP2000）
const YAZOKU_OTHER = "BS01-046" // 幻龍シェイロン（紫・夜族・名前に「ズ・」等なし）
const BURST_LIFE = "BS14-092" // ライフ減少後バースト（BP3000以下のスピリットすべて破壊）
const BURST_SUMMON = "BS14-010" // 相手の『召喚時』発揮後バースト（BP4000以下2体破壊＋1ドロー）
const BURST_IMMUNE = "BS44-034" // 七大英雄獣ライオ・アイアース（トラッシュに剣獣でセット中相手の効果を受けない／召喚時発揮後バースト）
const BURST_VANISH = "BSC15-005" // ソーグリズリー（相手による自分のスピリット消滅/破壊後バースト：相手スピリット2体疲労）
const ON_BURST_ACT = "BS14-022" // 幻双龍シェイロン（Lv2・コア4：ownBurstActivated で相手スピリットのコアを1個残し除去）
const SUMMON_DRAW = "BS01-030" // ボーン・バード（召喚時1ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZU_GUMUN_BA).name === "ズ・グムン・バ" && getCard(ZU_GUMUN_BA).type === "spirit", "CB12-008はズ・グムン・バ")
    assert(getCard(ZERO_ZERO_ONE).name === "仮面ライダー001" && getCard(ZERO_ZERO_ONE).type === "spirit", "CB12-018は仮面ライダー001")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(YAZOKU_OTHER).family.includes("夜族"), "BS01-046は夜族")
    assert(getCard(BURST_LIFE).effects.some((e) => e.kind === "burst" && e.event === "ownLifeDamaged"), "BS14-092はライフ減少後バースト")
    assert(getCard(BURST_SUMMON).effects.some((e) => e.kind === "burst" && e.event === "opponentSummonEffectResolved"), "BS14-010は召喚時発揮後バースト")
    assert(getCard(BURST_IMMUNE).name === "七大英雄獣ライオ・アイアース", "BS44-034はライオ・アイアース")
    assert(getCard(BURST_VANISH).effects.some((e) => e.kind === "burst" && e.event === "ownSpiritDestroyed" && e.alsoOnVanishByOpponent === true), "BSC15-005は消滅にも反応するバースト")
    assert(getCard(ON_BURST_ACT).effects.some((e) => e.kind === "fieldEvent" && e.event === "ownBurstActivated"), "BS14-022はownBurstActivated持ち")
    assert(getCard(SUMMON_DRAW).effects.some((e) => e.kind === "triggered" && e.trigger === "onSummon"), "BS01-030は召喚時効果持ち")
    // CB12-028 は data/staging/CB12.json にのみ存在するため、staging のカード名と CB12-008-e1 の picks の name の一致を照合する
    const stagingCb12 = JSON.parse(readFileSync("data/staging/CB12.json", "utf8")) as { cardId: string; name: string }[]
    const gegeru = stagingCb12.find((c) => c.cardId === "CB12-028")
    assert(gegeru !== undefined && gegeru.name === "殺人ゲーム“ゲゲル”", `staging の CB12-028 は空白なしの「殺人ゲーム“ゲゲル”」(実際=${gegeru?.name})`)
    const e1 = getCard(ZU_GUMUN_BA).effects.find((e) => e.id === "CB12-008-e1")
    const moveAct = e1?.kind === "triggered" && e1.action.type === "sequence" ? e1.action.actions[1] : undefined
    const pickName = moveAct?.type === "moveCards" && "picks" in moveAct ? moveAct.picks?.[1]?.name : undefined
    assert(pickName === gegeru?.name, `CB12-008-e1 の picks[1].name が CB12-028 の実カード名と一致する (pick=${pickName}, staging=${gegeru?.name})`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CB12-008 召喚時：合うカード1枚回収＋残り破棄／合わないカードしか無い場面 ===")
{
    const s = game("008-summon-hit")
    s.players.p1.hand = [ZU_GUMUN_BA]
    // デッキ上から3枚：ズ・グムン・バ（夜族＋「ズ・」）、幻龍シェイロン（夜族だが名前不一致）、バニラ
    s.players.p1.deck.unshift(ZU_GUMUN_BA, YAZOKU_OTHER, VANILLA)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB12-008召喚が成立する: ${err}`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ZU_GUMUN_BA, "夜族＋「ズ・」の1枚が手札に加わる")
    assert(s.players.p1.trashCards.length === 2, "残った2枚がトラッシュに置かれる")
}
{
    const s = game("008-summon-miss")
    s.players.p1.hand = [ZU_GUMUN_BA]
    // デッキ上から3枚：合わないカードのみ（夜族だが名前不一致のシェイロン＋バニラ2枚）
    s.players.p1.deck.unshift(YAZOKU_OTHER, VANILLA, VANILLA)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB12-008召喚（不発）が成立する: ${err}`)
    assert(s.players.p1.hand.length === 0, "合わないカードしか無いときは1枚も手札に加わらない")
    assert(s.players.p1.trashCards.length === 3, "オープンした3枚すべてが破棄される")
}

console.log("=== 2. CB12-008 別の夜族が相手に破壊されたとき、召喚時効果が発揮する ===")
{
    const s = game("008-other-yazoku")
    put(s, "p1", ZU_GUMUN_BA, 1)
    const other = put(s, "p1", YAZOKU_OTHER, 1)
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    destroySpirit(s, "p1", other.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ZU_GUMUN_BA, "別の夜族が相手に破壊され召喚時効果で1枚回収")
    assert(s.players.p1.trashCards.includes(VANILLA), "残りが破棄される")
}

console.log("=== 3. CB12-008 自身が相手に破壊されたとき（Lv1・Lv2）、破壊待機中でも召喚時効果が発揮する（Q14042） ===")
for (const [label, cores] of [["Lv1", 1], ["Lv2", 3]] as const) {
    const s = game(`008-self-destroy-${label}`)
    const me = put(s, "p1", ZU_GUMUN_BA, cores)
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ZU_GUMUN_BA, `自身破壊(${label})で召喚時効果が発揮し1枚回収`)
    assert(s.players.p1.field.spirits.length === 0, `自身破壊(${label})後はトラッシュへ移動している`)
}

console.log("=== 4. CB12-008 自身破壊・対話あり（interactiveTargets:true）で中断・再開しても発揮する ===")
{
    const s = game("008-self-destroy-interactive", true)
    const me = put(s, "p1", ZU_GUMUN_BA, 1)
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice !== null, "fieldEvent の任意確認で中断する")
    assert(isDestroyWaiting(me), "確認の時点でまだ破壊待機中")
    // 1回目：fieldEvent（CB12-008-e2）の発動確認「発動する」
    const r1 = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(r1 === null, `fieldEvent 確認が成立する: ${r1}`)
    // 2回目：召喚時効果（CB12-008-e1）の任意確認「発動する」
    assert(s.pendingChoice !== null, "召喚時効果の任意確認で中断する")
    const r2 = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(r2 === null, `召喚時効果 確認が成立する: ${r2}`)
    assert(s.pendingChoice === null, "すべて解決して中断が残らない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === ZU_GUMUN_BA, "対話ありの自身破壊でも召喚時効果で1枚回収")
}

console.log("=== 5. CB12-008 自身が自分の効果で破壊／夜族でないスピリット破壊では発揮しない ===")
{
    const s = game("008-own-destroy")
    const me = put(s, "p1", ZU_GUMUN_BA, 1)
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.players.p1.hand.length === 0, "自分の効果による破壊では発揮しない")
}
{
    const s = game("008-non-yazoku")
    put(s, "p1", ZU_GUMUN_BA, 1)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    destroySpirit(s, "p1", other.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === 0, "夜族でないスピリットの破壊では発揮しない")
}

console.log("=== 6. 破壊待機中にほかの経路で召喚時効果が動かないこと ===")
{
    const s = game("008-waiting-other-route")
    const me = put(s, "p1", ZU_GUMUN_BA, 1)
    me.waiting = { kind: "destroy", event: "dummy-wait-event" }
    s.players.p1.hand = []
    s.players.p1.deck.unshift(ZU_GUMUN_BA, VANILLA, VANILLA)
    // 通常の fireSummonTrigger（allowWhileWaiting なし）は canFireWhileWaiting で止まる
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 0, "破壊待機中に通常の fireSummonTrigger は動かない")
    // waitingEvent が一致しない状態からの fireEffect(ofSelf, onSummon) も止まる
    resolveAction(s, "p1", me, { type: "fireEffect", ofSelf: true, trigger: "onSummon" })
    assert(s.players.p1.hand.length === 0, "waitingEvent なしの fireEffect は破壊待機中で動かない")
}

console.log("=== 7. CB12-018 名前扱い（場・手札・トラッシュで仮面ライダーゼロワン） ===")
{
    const s = game("018-name-as")
    const me = put(s, "p1", ZERO_ZERO_ONE, 1)
    assert((me.namesAsContinuous ?? []).includes("仮面ライダーゼロワン"), "場で仮面ライダーゼロワンとしても扱う")
}

console.log("=== 8. CB12-018 召喚時：お互いのバーストは発動してトラッシュへ行き、効果は出ない／発動後誘発は起きる ===")
{
    const s = game("018-summon-deny-burst")
    s.players.p1.hand = [ZERO_ZERO_ONE]
    // p1：ライフ減少後バースト（BS14-092）＋ バースト発動後誘発（BS14-022 Lv2＝コア4）
    placeBurst(s, "p1", BURST_LIFE)
    put(s, "p1", ON_BURST_ACT, 4)
    // p2：召喚時発揮後バースト（BS14-010）＋ コア除去対象（BP2000・コア5）＋ 破壊されるか確認用の低BPスピリット
    placeBurst(s, "p2", BURST_SUMMON)
    const oppSp1 = put(s, "p2", VANILLA, 5)
    const oppSp2 = put(s, "p2", VANILLA, 3)
    const p2HandBefore = s.players.p2.hand.length

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB12-018召喚が成立する: ${err}`)
    assert(s.players.p1.life === 4, "自分のライフが1減っている")
    // 自分のライフ減少後バースト：発動してトラッシュへ行き、BP3000以下破壊は起きない
    assert(s.players.p1.burst === null, "p1のライフ減少後バーストは発動している")
    assert(s.players.p1.trashCards.includes(BURST_LIFE), "p1のバーストカードはトラッシュへ置かれる")
    // 相手の召喚時発揮後バースト：発動してトラッシュへ行き、破壊も1ドローも起きない
    assert(s.players.p2.burst === null, "p2の召喚時発揮後バーストは発動している")
    assert(s.players.p2.trashCards.includes(BURST_SUMMON), "p2のバーストカードはトラッシュへ置かれる")
    assert(s.players.p2.hand.length === p2HandBefore, "p2のバーストの1ドロー効果は発揮しない")
    // どちらのバースト破壊も出ていないので、BP2000の2体は場に残っている
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "バーストの破壊効果が出ずoppSp1が残る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "バーストの破壊効果が出ずoppSp2が残る")
    // バースト発動後の誘発（BS14-022 Lv2：相手スピリット2体のコアを1個残して除去）は起きている
    assert(oppSp1.cores === 1 && oppSp2.cores === 1, `バースト発動後の誘発が起きている (oppSp1=${oppSp1.cores}, oppSp2=${oppSp2.cores})`)
}

console.log("=== 9. CB12-018 召喚時・対話あり（選択待ちを挟んでも denyBurstEffect が維持される） ===")
{
    const s = game("018-summon-interactive", true)
    s.players.p1.hand = [ZERO_ZERO_ONE]
    placeBurst(s, "p2", BURST_SUMMON)
    const oppSp1 = put(s, "p2", VANILLA, 3)
    const oppSp2 = put(s, "p2", VANILLA, 3)
    const p2HandBefore = s.players.p2.hand.length

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `対話ありCB12-018召喚が成立する: ${err}`)
    // removeCores(spread, count:2) の対象選択（1個目・2個目）→ 相手バースト発動確認を順に答える
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 15) {
        const pc = s.pendingChoice
        let r: string | null = null
        if (pc.kind === "target") {
            r = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option") {
            r = handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "発動する" })
        }
        assert(r === null, `対話選択 ${guard} が成立する: ${r}`)
    }
    assert(s.pendingChoice === null, "すべての対話選択が完了する")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_SUMMON), "対話ありでも相手バーストは発動してトラッシュへ行く")
    assert(s.players.p2.hand.length === p2HandBefore, "対話ありでも相手バーストの効果（1ドロー）は出ない")
    assert(oppSp1.cores + oppSp2.cores === 4, "CB12-018のコア除去2個は実行されている")
}

console.log("=== 10. CB12-018 同じターンの後の別のきっかけのバーストは効果が出る ===")
{
    const s = game("018-later-burst-works")
    s.players.p1.hand = [ZERO_ZERO_ONE, SUMMON_DRAW]
    put(s, "p2", VANILLA, 3)
    const r1 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(r1 === null, `CB12-018召喚が成立する: ${r1}`)
    // 同じターンの後で、相手が召喚時発揮後バーストをセットし、別スピリットを召喚
    placeBurst(s, "p2", BURST_SUMMON)
    const p2HandBefore = s.players.p2.hand.length
    const r2 = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(r2 === null, `別スピリット召喚が成立する: ${r2}`)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_SUMMON), "後のバーストは発動してトラッシュへ行く")
    assert(s.players.p2.hand.length === p2HandBefore + 1, "同じターンの後の別のきっかけのバーストは効果（1ドロー）が出る")
}

console.log("=== 11. CB12-018 セット中『相手の効果を受けない』バーストも効果は出ない（Q14058） ===")
{
    const s = game("018-immune-burst")
    s.players.p1.hand = [ZERO_ZERO_ONE]
    // p2のトラッシュに剣獣（BS44-034）を置いてセット中耐性を有効化
    s.players.p2.trashCards.push(BURST_IMMUNE)
    placeBurst(s, "p2", BURST_IMMUNE)
    put(s, "p2", VANILLA, 3)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB12-018召喚（耐性バースト対面）が成立する: ${err}`)
    assert(s.players.p2.burst === null, "ライオ・アイアースは発動している")
    assert(s.players.p2.trashCards.filter((id) => id === BURST_IMMUNE).length === 2, "発動したライオ・アイアースはトラッシュへ置かれる")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === BURST_IMMUNE), "耐性付きバーストでも効果（召喚）は発揮しない")
    assert(!s.players.p1.field.spirits.some((x) => x.isRested), "耐性付きバーストでも効果（疲労）は発揮しない")
}

console.log("=== 12. CB12-018 ライフ1で召喚するとライフ0で敗北する（Q14059） ===")
{
    const s = game("018-life1-lose")
    s.players.p1.life = 1
    s.players.p1.hand = [ZERO_ZERO_ONE]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `ライフ1でのCB12-018召喚が成立する: ${err}`)
    assert(s.players.p1.life === 0, "ライフが0になる")
    assert(s.winner === "p2", "ライフ0になりp1が敗北する（winner=p2）")
}

console.log("=== 13. CB12-018 アタック時：トラッシュのコア4個で相手バースト効果が止まり、3個・Lv1・非アタック中は止まらない ===")
for (const [label, cores, trashCores, attacking, expectBlocked] of [
    ["Lv2・トラッシュ4・アタック中→止まる", 3, 4, true, true],
    ["Lv2・トラッシュ3・アタック中→止まらない", 3, 3, true, false],
    ["Lv1・トラッシュ4・アタック中→止まらない", 1, 4, true, false],
    ["Lv2・トラッシュ4・非アタック中→止まらない", 3, 4, false, false],
] as const) {
    const s = game(`018-attack-${label}`)
    const me = put(s, "p1", ZERO_ZERO_ONE, cores)
    const target = put(s, "p1", VANILLA, 1) // BP2000：BS14-092の効果が出れば破壊される
    s.players.p1.trashCores = trashCores
    placeBurst(s, "p2", BURST_LIFE)
    if (attacking) {
        s.phase = "attack"
        const err = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(err === null, `${label} アタック宣言が成立する: ${err}`)
        assert(takeLifeAndResolve(s, "p2") === null, `${label} ライフで受ける`)
    } else {
        // メインステップで相手のライフを減らす
        resolveAction(s, "p1", me, { type: "lifeCrush", count: 1, dest: "reserve" })
    }
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_LIFE), `${label}: バーストは発動してトラッシュへ行く`)
    const survived = s.players.p1.field.spirits.some((x) => x.instanceId === target.instanceId)
    assert(survived === expectBlocked, `${label}: バースト効果阻止=${expectBlocked} (実際=${survived})`)
}

console.log("=== 14. CB12-018 コア除去で消滅したときの alsoOnVanishByOpponent バースト（BSC15-005） ===")
{
    // CB12-018 の召喚時コア除去で相手スピリットが消滅：BSC15-005 は発動してトラッシュへ行き、効果（疲労）は出ない
    const s = game("018-vanish-burst-denied")
    s.players.p1.hand = [ZERO_ZERO_ONE]
    const ally = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1) // コア1個なので2個除去で消滅する
    placeBurst(s, "p2", BURST_VANISH)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB12-018召喚（消滅バースト対面）が成立する: ${err}`)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットがコア除去で消滅している")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_VANISH), "BSC15-005は発動してトラッシュへ行く")
    assert(!ally.isRested && s.players.p1.field.spirits.every((sp) => !sp.isRested), "denyBurstEffect により BSC15-005 の疲労効果は発揮しない")
}
{
    // 対照：別の効果（denyBurstEffect なし）でのコア除去消滅なら、BSC15-005 は発動して効果（疲労）も出る
    const s = game("018-vanish-burst-normal")
    const src = put(s, "p1", VANILLA, 1)
    const ally = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST_VANISH)

    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 })
    assert(s.players.p2.field.spirits.length === 0, "対照：相手スピリットが消滅している")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_VANISH), "対照：BSC15-005は発動してトラッシュへ行く")
    assert(src.isRested && ally.isRested, "対照：別効果の消滅では BSC15-005 の疲労効果が発揮する")
}
{
    // 混在グループ：同じ groupKey に印あり（denyBurstEffect）と印なしが混ざるときは止めない
    const s = game("018-vanish-burst-mixed-group")
    const sp1 = put(s, "p1", VANILLA, 1)
    const sp2 = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", BURST_VANISH)
    s.pendingBurstDestroyQueue = [
        {
            pid: "p2",
            groupKey: "mixed-g",
            cardId: VANILLA,
            name: getCard(VANILLA).name,
            colors: ["red"],
            families: [],
            hostCost: 1,
            braves: [],
            byOpponentEffect: false,
            vanishedByOpponent: true,
            destroyedBp: 2000,
            burstEffectDeniedFor: "both",
            setCardId: BURST_VANISH,
            trashCountBefore: 0,
        },
        {
            pid: "p2",
            groupKey: "mixed-g",
            cardId: VANILLA,
            name: getCard(VANILLA).name,
            colors: ["red"],
            families: [],
            hostCost: 1,
            braves: [],
            byOpponentEffect: false,
            vanishedByOpponent: true,
            destroyedBp: 2000,
            setCardId: BURST_VANISH,
            trashCountBefore: 0,
        },
    ]
    fireQueuedDestroyBursts(s)
    applyDeclaredBursts(s, true)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_VANISH), "混在グループ：BSC15-005は発動してトラッシュへ行く")
    assert(sp1.isRested && sp2.isRested, "混在グループ：印なしが混ざるのでバースト効果は止まらない")
}

console.log("すべてのチェックに合格しました 🎉（part2240）")
