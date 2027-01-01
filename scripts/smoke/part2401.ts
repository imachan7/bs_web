// smoke パート2401（#2633 PR② SD58 u04：SD58-001・011・012・013 と
// 部品 F5558-17（オープンした側が召喚/配置の選択より前に解決）・F5558-18（オープンされた
// カード自身の無償・疲労・重複しない召喚）・F5558-19（スピリットとネクサスを合計数だけ
// 混ぜてデッキの下へ）・F5558-20（両陣営の低コストネクサスすべてのシンボル0）。
// 設計は docs/design/SD5558_PLAN.md・SD5558_PARTS.md、Q&A は SD58_QA.md Q17301・Q17308〜Q17310）
import {
    act,
    assert,
    createGame,
    fireBurstOnEvent,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { nexusEffectsDisabledFor } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { entryActive } from "../../shared/rules/effectStop"

const C001 = "SD58-001" // ［スクールバンド］ローリア・シープス（黄・コスト2）
const C002 = "SD58-002" // ［スクールバンド］ラビィ・ダーリン「Ba」（黄・コスト3）
const C003 = "SD58-003" // ［スクールバンド］ジャンヌ・ドラニエス「Dr」（黄・コスト3）
const C005 = "SD58-005" // ［スクールバンド］グリーフィア・ダルク「Key」（黄・コスト4）
const C008 = "SD58-008" // ［スクールバンド］リアス・ウロヴォルン「Ba」（黄・コスト5）
const C009 = "SD58-009" // ［スクールバンド］スピニア・スコール「Vo/Gt」（黄・コスト6・系統：詩姫）
const C011 = "SD58-011" // ［スクールバンド］リオル・ティーダ「Vo/Gt」（黄・コスト7）
const C012 = "SD58-012" // ［スクールバンド］モモ・ギュウモンジェ「Gt」（黄・コスト8）
const C013 = "SD58-013" // 開演！ スクールバンド「Vo/Gt/Key/Ba/Dr」（黄・コスト4・ネクサス）
const NEXUS3 = "BS02-084" // 祝福されし大聖堂（黄・コスト3・ネクサス・シンボル黄1）
const NEXUS4 = "BS01-099" // 百識の谷（赤・コスト4・ネクサス・シンボル赤1）
const GW2 = "BS47-10thX02" // 創界神ダン（コスト2・創界神ネクサス・神シンボル1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BLUE_NEXUS_GUARD = "BS42-065" // 龍皇海賊団 操舵のビッグマウス（青・自分の青ネクサスは相手の効果で手札/デッキに戻らない）
const BLUE_NEXUS = "BS42-088" // 龍皇海賊団の隠し港（青・ネクサス）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C001).name === "［スクールバンド］ローリア・シープス" && getCard(C001).cost === 2, "001はローリア・シープス")
    assert(getCard(C011).name === "［スクールバンド］リオル・ティーダ「Vo/Gt」" && getCard(C011).cost === 7, "011はリオル・ティーダ「Vo/Gt」")
    assert(getCard(C012).name === "［スクールバンド］モモ・ギュウモンジェ「Gt」" && getCard(C012).cost === 8, "012はモモ・ギュウモンジェ「Gt」")
    assert(getCard(C013).name === "開演！ スクールバンド「Vo/Gt/Key/Ba/Dr」" && getCard(C013).type === "nexus" && getCard(C013).cost === 4, "013は開演！ スクールバンド")
    assert(getCard(C008).name.includes("リアス・ウロヴォルン"), "008はリアス・ウロヴォルンを含む")
    assert(getCard(C009).family.includes("詩姫") && getCard(C009).cost === 6, "009は系統：詩姫・コスト6")
    assert(getCard(NEXUS3).type === "nexus" && getCard(NEXUS3).cost === 3 && getCard(NEXUS3).symbol.length === 1, "NEXUS3はコスト3・シンボル1")
    assert(getCard(NEXUS4).type === "nexus" && getCard(NEXUS4).cost === 4 && getCard(NEXUS4).symbol.length === 1, "NEXUS4はコスト4・シンボル1")
    assert(getCard(GW2).cost === 2 && getCard(GW2).symbol.length === 1, "GW2はコスト2・シンボル1")
}

function game(seed: string, deckTop: string[] = []): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = [...deckTop, ...Array.from({ length: 40 }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// 選択待ちを答え切る。対象は targetIds の順（無ければ先頭）、カードは先頭、
// 選択肢は optionLabel（無ければ先頭。置くコアの数は最小＝先頭）
function drain(s: GameState, label: string, opts: { targetIds?: string[]; optionLabel?: string } = {}): void {
    const targetIds = [...(opts.targetIds ?? [])]
    for (let i = 0; i < 30 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            const wanted = targetIds.findIndex((id) => pc.candidates.includes(id))
            const id = wanted >= 0 ? targetIds.splice(wanted, 1)[0]! : pc.candidates[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id }) === null, `${label}: 対象を選ぶ`)
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, `${label}: カードを選ぶ`)
        } else if (pc.kind === "option") {
            const option = opts.optionLabel !== undefined && pc.options!.includes(opts.optionLabel) ? opts.optionLabel : pc.options![0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option }) === null, `${label}: 「${option}」を選ぶ`)
        } else {
            assert(false, `${label}: 想定外の選択待ち ${pc.kind}`)
            return
        }
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

console.log("=== 1. 001-2 スクールバンドの【共鳴】でオープンされ、疲労状態で無償召喚できる（F5558-18） ===")
{
    const s = game("2401-001-open-summon", [C001])
    const me = putOnField(s, "p1", C002, 3) // Lv2【共鳴：Ba/Dr】。001は名前条件に合わない
    fireTrigger(s, "p1", me, "onAttack")
    drain(s, "1", { optionLabel: "発動する" })
    // drain の先頭選択は「コストを支払わずに召喚する」のはず。召喚されていたら成立
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === C001)
    assert(summoned !== undefined, "1: 名前条件に合わなくても001が召喚された")
    assert(summoned!.isRested === true, "1: 疲労状態で召喚された")
    assert(!s.players.p1.trashCards.includes(C001), "1: 破棄されていない")

    const s2 = game("2401-001-open-decline", [C001])
    const me2 = putOnField(s2, "p1", C002, 3)
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1b: 【共鳴】を発動")
    assert(
        s2.pendingChoice?.kind === "option" && s2.pendingChoice.options!.includes("コストを支払わずに召喚する"),
        "1b: 無償召喚の選択肢が出る",
    )
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "1b: 召喚を断る")
    drain(s2, "1b")
    assert(!s2.players.p1.field.spirits.some((i) => i.cardId === C001), "1b: 断れば召喚されない")
    assert(s2.players.p1.trashCards.includes(C001), "1b: 断れば破棄される")
}

console.log("=== 2. 001-2 同じオープンで2枚開いても1枚だけ（重複しない）／スクールバンドでない発生源では出ない ===")
{
    const s = game("2401-001-duplicate", [C001, C001])
    const me = putOnField(s, "p1", C011, 1) // Lv1【共鳴砲】で2枚オープン
    fireTrigger(s, "p1", me, "onAttack")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2: 【共鳴砲】を発動")
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.options!.includes("コストを支払わずに召喚する"),
        "2: 無償召喚の選択肢が出る",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "コストを支払わずに召喚する" }) === null, "2: 1枚目を召喚")
    drain(s, "2")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === C001).length === 1, "2: 召喚できるのは1枚だけ")
    assert(s.players.p1.trashCards.filter((id) => id === C001).length === 1, "2: 2枚目は破棄される")

    // スクールバンドでない自分のスピリットの効果でオープンされても出ない
    const s2 = game("2401-001-non-schoolband", [C001])
    const vanilla = putOnField(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", vanilla, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
        ],
    })
    drain(s2, "2b")
    assert(!s2.players.p1.field.spirits.some((i) => i.cardId === C001), "2b: スクールバンドでないスピリットのオープンでは召喚できない")
    assert(s2.players.p1.trashCards.includes(C001), "2b: 破棄された")

    // 相手の効果で自分のデッキがオープンされても出ない（自分のスピリット限定）
    const s3 = game("2401-001-opponent-opener", [C001])
    const oppMe = putOnField(s3, "p2", C002, 3)
    resolveAction(s3, "p2", oppMe, {
        type: "sequence",
        actions: [
            { type: "revealOpen", from: "opponentDeck", count: 1 },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
        ],
    })
    drain(s3, "2c")
    assert(!s3.players.p1.field.spirits.some((i) => i.cardId === C001), "2c: 相手の効果でオープンされた001は召喚できない")
    assert(s3.players.p1.trashCards.includes(C001), "2c: 破棄された")
}

console.log("=== 3. 001-3 Lv2 相手の効果で破壊・戻される「Dr」と自身が疲労状態で残る（Q17301） ===")
{
    const s = game("2401-001-revive")
    putOnField(s, "p1", C001, 2) // Lv2
    const dr = putOnField(s, "p1", C003, 1) // 「Dr」を含む
    const opp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ジャンヌ" } })
    drain(s, "3")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === dr.instanceId), "3: 「Dr」は場に残った")
    assert(dr.isRested === true, "3: 疲労状態で残った")

    // 自身も残る
    const s2 = game("2401-001-revive-self")
    const self = putOnField(s2, "p1", C001, 2)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { nameContains: "ローリア" } })
    drain(s2, "3b")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === self.instanceId) && self.isRested === true, "3b: 自身も疲労状態で残る")

    // 自分の効果で破壊されたときは残れない
    const s3 = game("2401-001-revive-own")
    putOnField(s3, "p1", C001, 2)
    const dr3 = putOnField(s3, "p1", C003, 1)
    const own = putOnField(s3, "p1", VANILLA, 1)
    resolveAction(s3, "p1", own, { type: "destroy", count: 1, side: "own", filter: { nameContains: "ジャンヌ" } })
    drain(s3, "3c")
    assert(!s3.players.p1.field.spirits.some((i) => i.instanceId === dr3.instanceId), "3c: 自分の効果では残れない")

    // Lv1では残れない
    const s4 = game("2401-001-revive-lv1")
    putOnField(s4, "p1", C001, 1) // Lv1
    const dr4 = putOnField(s4, "p1", C003, 1)
    const opp4 = putOnField(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", opp4, { type: "destroy", count: 1, filter: { nameContains: "ジャンヌ" } })
    drain(s4, "3d")
    assert(!s4.players.p1.field.spirits.some((i) => i.instanceId === dr4.instanceId), "3d: Lv1では残れない")

    // 消滅したときは残れない（Q17301。相手の効果でコアを取り除かれて消滅）
    const s5 = game("2401-001-revive-vanish")
    putOnField(s5, "p1", C001, 2) // Lv2
    const dr5 = putOnField(s5, "p1", C003, 1)
    assert(dr5.cores === 1, "3e: 前提として「Dr」のコアは1個")
    const opp5 = putOnField(s5, "p2", VANILLA, 1)
    resolveAction(s5, "p2", opp5, { type: "removeCores", from: ["spirit"], side: "opponent", target: "one", count: 1, to: "reserve", filter: { nameContains: "ジャンヌ" } })
    drain(s5, "3e")
    assert(!s5.players.p1.field.spirits.some((i) => i.instanceId === dr5.instanceId), "3e: 消滅したときは残れない")
    assert(s5.players.p1.trashCards.includes(C003), "3e: 消滅した「Dr」はトラッシュへ")
}

console.log("=== 4. 011-2/011-3【共鳴砲】で対象が開いたら召喚/配置より先にライフのコア1個（Q17309・Q17310） ===")
{
    const s = game("2401-011-life-first", [C008, VANILLA])
    const me = putOnField(s, "p1", C011, 3) // Lv2
    const lifeBefore = s.players.p2.life
    fireTrigger(s, "p1", me, "onAttack")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "4: 【共鳴砲】を発動")
    assert(s.players.p2.life === lifeBefore - 1, "4: 召喚/配置の選択より先に相手ライフのコア1個がリザーブへ")
    drain(s, "4")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C008), "4: 「Ba」を含む008が召喚された")
    assert(s.players.p1.trashCards.includes(VANILLA), "4: 残りは破棄された")
    assert(s.players.p2.life === lifeBefore - 1, "4: ライフ減少は1個だけ")

    // 対象が2枚開いても1個だけ（Q17310）
    const s2 = game("2401-011-life-two", [C008, C009])
    const me2 = putOnField(s2, "p1", C011, 3)
    const life2 = s2.players.p2.life
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "4b: 【共鳴砲】を発動")
    assert(s2.players.p2.life === life2 - 1, "4b: 対象2枚でもライフのコアは1個だけ")
    drain(s2, "4b")

    // Lv1では置かれない
    const s3 = game("2401-011-life-lv1", [C008, VANILLA])
    const me3 = putOnField(s3, "p1", C011, 1) // Lv1
    const life3 = s3.players.p2.life
    fireTrigger(s3, "p1", me3, "onAttack")
    drain(s3, "4c", { optionLabel: "発動する" })
    assert(s3.players.p2.life === life3, "4c: Lv1ではライフのコアは置かれない")
    assert(s3.players.p1.field.spirits.some((i) => i.cardId === C008), "4c: 召喚自体はできる")

    // 対象でないカードだけなら置かれない（002は詩姫だがコスト3）
    const s4 = game("2401-011-life-miss", [C002, VANILLA])
    const me4 = putOnField(s4, "p1", C011, 3)
    const life4 = s4.players.p2.life
    fireTrigger(s4, "p1", me4, "onAttack")
    drain(s4, "4d", { optionLabel: "発動する" })
    assert(s4.players.p2.life === life4, "4d: 対象でないカードだけでは置かれない")
}

console.log("=== 5. 012-2 バースト：スピリットとネクサスを合わせて2つデッキの下へ、無償召喚（F5558-19） ===")
{
    const s = game("2401-012-burst")
    placeBurst(s, "p1", C012)
    const oppSpirit = putOnField(s, "p2", VANILLA, 1)
    const oppNexus = putOnField(s, "p2", NEXUS3, 0)
    putOnField(s, "p2", VANILLA, 1) // 候補を増やして選択させる
    fireBurstOnEvent(s, "p1", "opponentSummonEffectResolved", undefined, undefined, undefined)
    drain(s, "5", { targetIds: [oppSpirit.instanceId, oppNexus.instanceId], optionLabel: "発動する" })
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === oppSpirit.instanceId), "5: 選んだスピリットは場を離れた")
    assert(!s.players.p2.field.nexuses.some((i) => i.instanceId === oppNexus.instanceId), "5: 選んだネクサスも場を離れた")
    assert(s.players.p2.deck.slice(-2).includes(VANILLA) && s.players.p2.deck.slice(-2).includes(NEXUS3), "5: 2つともデッキの下に戻った")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C012), "5: このカードが無償召喚された")

    // 候補が1つだけならいる分だけ戻して召喚する
    const s2 = game("2401-012-burst-one")
    placeBurst(s2, "p1", C012)
    const onlyNexus = putOnField(s2, "p2", NEXUS3, 0)
    fireBurstOnEvent(s2, "p1", "opponentSummonEffectResolved", undefined, undefined, undefined)
    drain(s2, "5b", { optionLabel: "発動する" })
    assert(!s2.players.p2.field.nexuses.some((i) => i.instanceId === onlyNexus.instanceId), "5b: ネクサス1つだけでも戻る")
    assert(s2.players.p1.field.spirits.some((i) => i.cardId === C012), "5b: 無償召喚された")
}

console.log("=== 6. 012-3 Lv2【共鳴：Key/Ba/Dr】で「Key」を含むカードを召喚／名前が合わなければ破棄 ===")
{
    const s = game("2401-012-kyomei", [C005])
    const me = putOnField(s, "p1", C012, 2) // Lv2
    fireTrigger(s, "p1", me, "onAttack")
    drain(s, "6", { optionLabel: "発動する" })
    assert(s.players.p1.field.spirits.some((i) => i.cardId === C005), "6: 「Key」を含む005が召喚された")

    const s2 = game("2401-012-kyomei-miss", [VANILLA])
    const me2 = putOnField(s2, "p1", C012, 2)
    fireTrigger(s2, "p1", me2, "onAttack")
    drain(s2, "6b", { optionLabel: "発動する" })
    assert(s2.players.p1.trashCards.includes(VANILLA), "6b: 名前が合わなければ破棄される")
}

console.log("=== 7. 013-1 メインステップ中、両陣営のコスト3以下のネクサスは効果が発揮されずシンボル0（F5558-20） ===")
{
    const s = game("2401-013-main")
    putOnField(s, "p1", C013, 0) // Lv1・コスト4（自身は当たらない）
    const ownNexus = putOnField(s, "p1", NEXUS3, 0)
    const oppNexus = putOnField(s, "p2", NEXUS3, 0)
    const oppNexus4 = putOnField(s, "p2", NEXUS4, 0)
    const oppGw = putOnField(s, "p2", GW2, 0)
    s.phase = "main"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ownNexus) === 0, "7: 自分のコスト3ネクサスのシンボルは0")
    assert(instanceSymbolCount(oppNexus) === 0, "7: 相手のコスト3ネクサスのシンボルは0")
    assert(instanceSymbolCount(oppGw) === 1, "7: コスト2でも創界神ネクサスのシンボルは0にならない（創界神ネクサス対象の効果しか受けない）")
    const ownGw = putOnField(s, "p1", "SD55-X01", 0) // 放浪の創界神ロロ（コスト2。e1 は『自分のメインステップ』の【神域】）
    const domain = getCard("SD55-X01").effects.find((e) => e.kind === "symbolWhenSummoning")
    assert(domain?.kind === "symbolWhenSummoning" && entryActive(s, "p1", ownGw, domain, 1), "7: コスト2の創界神ネクサスの効果は止まらない")
    assert(instanceSymbolCount(oppNexus4) === 1, "7: コスト4のネクサスは通常どおり")
    assert(nexusEffectsDisabledFor(s, "p1", ownNexus), "7: 自分のコスト3ネクサスの効果は発揮されない")
    assert(nexusEffectsDisabledFor(s, "p2", oppNexus), "7: 相手のコスト3ネクサスの効果は発揮されない")
    assert(!nexusEffectsDisabledFor(s, "p2", oppNexus4), "7: コスト4のネクサスの効果は止まらない")

    // メインステップ以外では通常どおり
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ownNexus) === 1 && instanceSymbolCount(oppNexus) === 1, "7b: アタックステップではシンボルが戻る")
    assert(!nexusEffectsDisabledFor(s, "p1", ownNexus), "7b: アタックステップでは効果が止まらない")
}

console.log("=== 8. 013-2 Lv2 自分のアタックステップに【共鳴】持ちがアタックしたら1枚オープンして上か下へ ===")
{
    const s = game("2401-013-open", [VANILLA])
    putOnField(s, "p1", C013, 1) // Lv2
    const attacker = putOnField(s, "p1", C009, 1) // Lv1【共鳴】持ち
    s.phase = "attack"
    s.turnPlayer = "p1"
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // 【共鳴】自身の発動確認は断り、013の確認だけ受ける
    for (let i = 0; i < 30 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options!.some((o) => o.includes("開演"))) {
            const order = pc.options!.find((o) => o.includes("開演"))!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: order }) === null, "8: 013から解決する順番を選ぶ")
        } else if (pc.kind === "option" && pc.prompt.includes("開演") && pc.options!.includes("発動する")) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: "発動する" }) === null, "8: 013を発動")
        } else if (pc.kind === "option" && pc.options!.includes("発動する")) {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "8: 【共鳴】自身は断る")
        } else if (pc.kind === "option") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }) === null, "8: 上か下を選ぶ")
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "8: 対象を選ぶ")
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "8: カードを選ぶ")
        } else {
            assert(false, `8: 想定外の選択待ち ${pc.kind}`)
            break
        }
    }
    assert(s.pendingChoice === null, "8: 選択待ちが残らない")
    assert(!s.players.p1.trashCards.includes(VANILLA), "8: オープンしたカードは破棄されない")
    assert(s.players.p1.deck[0] === VANILLA || s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "8: デッキの上か下に戻った")

    // 【共鳴】/【共鳴砲】を持たないスピリットのアタックでは出ない
    const s2 = game("2401-013-open-miss", [VANILLA])
    putOnField(s2, "p1", C013, 1)
    const vanilla = putOnField(s2, "p1", VANILLA, 1)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    act(s2, "p1", { type: "attack", instanceId: vanilla.instanceId })
    assert(s2.pendingChoice === null, "8b: 【共鳴】を持たないアタックでは確認が出ない")
    assert(s2.players.p1.deck[0] === VANILLA, "8b: デッキはそのまま")
}

console.log("=== 9. スピリット/ネクサス合計戻しでも、色で守られるネクサスは戻らない（手札・デッキの下） ===")
{
    assert(getCard(BLUE_NEXUS_GUARD).name === "龍皇海賊団 操舵のビッグマウス", "9: 前提として守る側はビッグマウス")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.includes("blue"), "9: 前提として守られるネクサスは青")
    assert(getCard(RED_NEXUS).type === "nexus" && !getCard(RED_NEXUS).colors.includes("blue"), "9: 前提として守られないネクサスは青でない")

    for (const to of ["hand", "deckBottom"] as const) {
        // 守られる色（青）のネクサスは戻らない
        const s = game(`2401-nexus-guard-${to}`)
        putOnField(s, "p2", BLUE_NEXUS_GUARD, 1)
        const blue = putOnField(s, "p2", BLUE_NEXUS, 0)
        const src = putOnField(s, "p1", VANILLA, 1)
        resolveAction(s, "p1", src, to === "hand" ? { type: "return", to: "hand", count: 1, nexus: "also" } : { type: "return", to: "deckBottom", count: 1, nexus: "also" })
        drain(s, `9-${to}`, { targetIds: [blue.instanceId] })
        assert(s.players.p2.field.nexuses.some((i) => i.instanceId === blue.instanceId), `9-${to}: 青ネクサスは${to === "hand" ? "手札" : "デッキの下"}に戻らない`)

        // 違う色（赤）のネクサスは戻る
        const s2 = game(`2401-nexus-guard-miss-${to}`)
        putOnField(s2, "p2", BLUE_NEXUS_GUARD, 1)
        const red = putOnField(s2, "p2", RED_NEXUS, 0)
        const src2 = putOnField(s2, "p1", VANILLA, 1)
        resolveAction(s2, "p1", src2, to === "hand" ? { type: "return", to: "hand", count: 1, nexus: "also" } : { type: "return", to: "deckBottom", count: 1, nexus: "also" })
        drain(s2, `9b-${to}`, { targetIds: [red.instanceId] })
        assert(!s2.players.p2.field.nexuses.some((i) => i.instanceId === red.instanceId), `9b-${to}: 赤ネクサスは場を離れる`)
        if (to === "hand") assert(s2.players.p2.hand.includes(RED_NEXUS), "9b-hand: 赤ネクサスは手札に戻った")
        else assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === RED_NEXUS, "9b-deckBottom: 赤ネクサスはデッキの下に戻った")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2401）")
