// smoke パート1811（BSC28 u04：F8 chooseActionMode 枝ごと条件・F9 return deckBottom opponentBrave・
// F10 shikiRensa＋ownDistinctTeamSpiritsAtLeast、および6枚の全効果発火。issue #1820）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { activeConstraints, instanceSymbolUnits } from "../../shared/rules"

const CP02 = "BSC28-CP02" // ［虹色の才覚］キリカ（黄・詩姫・コスト4）
const X03 = "BSC28-X03" // ［歌姫神］ゼクシア・テンマ（黄・詩姫・アブソリューツ・コスト9）
const C029 = "BSC28-029" // ［学園制服］シエラ・ムルセーヌ（黄・詩姫・トワイライトゴシック・コスト6）
const C037 = "BSC28-037" // ［学園制服］ムゥ（黄・詩姫・プリティアニマルズ/アブソリューツ・コスト5）
const C039 = "BSC28-039" // ［可愛さリンリン］フーガ・リン（黄・詩姫・プリティアニマルズ・コスト2）
const C047 = "BSC28-047" // ［学園制服］ペンタンリュックのラクェル（黄・詩姫・レジェンドール・コスト5）
const DIVA = "BSC28-004" // ［学園制服］エマ・ジーン（黄・詩姫・コスト3）
const PENTAN = "BS02-058" // ペンタン（黄・スピリット）
const BRAVE = "KF-08" // マッハ・ツイスター（ブレイヴ・合体条件コスト4以上）
const HOST = "BS24-039" // ワイバーンベリル（白・コスト8）
const ULT = "SD20-008" // アルティメットキャノン・ベル（白・アルティメット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP02).name === "［虹色の才覚］キリカ" && getCard(CP02).family.includes("詩姫"), "CP02はキリカ")
    assert(getCard(X03).name === "［歌姫神］ゼクシア・テンマ" && (getCard(X03).team ?? []).includes("アブソリューツ"), "X03はゼクシア・テンマ")
    assert(getCard(C029).name === "［学園制服］シエラ・ムルセーヌ" && (getCard(C029).team ?? []).includes("トワイライトゴシック"), "029はシエラ・ムルセーヌ")
    assert(getCard(C037).name === "［学園制服］ムゥ" && (getCard(C037).team ?? []).length === 2, "037はムゥ（2チーム）")
    assert(getCard(C039).name === "［可愛さリンリン］フーガ・リン" && getCard(C039).cost === 2, "039はフーガ・リン")
    assert(getCard(C047).name === "［学園制服］ペンタンリュックのラクェル" && (getCard(C047).team ?? []).includes("レジェンドール"), "047はラクェル")
    assert(getCard(DIVA).family.includes("詩姫") && getCard(DIVA).cost === 3, "004はコスト3の詩姫")
    assert(getCard(PENTAN).name === "ペンタン" && getCard(PENTAN).type === "spirit", "BS02-058はペンタン")
    assert(getCard(BRAVE).type === "brave" && getCard(HOST).cost === 8 && getCard(ULT).type === "ultimate", "ブレイヴ・ホスト・アルティメットの確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. CP02-1 Sバースト：相手アタック後に自分のスピリットを回復し、このカードを無償召喚する ===")
{
    const s = game("cp02-burst", true)
    const mine = put(s, "p1", VANILLA, 1, true)
    const atk = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", CP02)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    // アタック後のバースト確認まで進める（フラッシュを閉じる）
    for (let i = 0; i < 6 && s.pendingChoice === null; i++) {
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
    }
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "Sバーストの発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: mine.instanceId })
    }
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(mine.isRested === false, "CP02-1：自分のスピリットが回復した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CP02), "CP02-1：キリカがコストを支払わずに召喚された")

    // 自分のスピリットがいなくても召喚できる（Q12089）
    const s2 = game("cp02-burst-no-spirit", true)
    const atk2 = put(s2, "p2", ULT, 1)
    placeBurst(s2, "p1", CP02)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    handleAction(s2, "p2", { type: "attack", instanceId: atk2.instanceId })
    for (let i = 0; i < 6 && s2.pendingChoice === null; i++) {
        handleAction(s2, "p1", { type: "pass" })
        handleAction(s2, "p2", { type: "pass" })
    }
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "相手アルティメットのアタック後でもSバースト確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    if (s2.pendingChoice?.kind === "option") {
        handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! })
    }
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === CP02), "CP02-1：自分のスピリットがいなくても召喚できた（Q12089）")
}

console.log("=== 2. F8・F9 CP02-2：詩姫2体では2体以上の枝だけが出て、相手の合体ブレイヴをデッキの下に戻す ===")
{
    const s = game("cp02-mode-2", true)
    const kirika = put(s, "p1", CP02, 2) // Lv2・詩姫1体目（自身も数える Q12090）
    const diva = put(s, "p1", DIVA, 1) // 詩姫2体目
    const host = put(s, "p2", HOST, 1)
    const brave = createInstance(BRAVE, s.turn, 0)
    attachBrave(s, "p2", host, brave)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: diva.instanceId }) // フラッシュタイミングに入る
handleAction(s, "p2", { type: "pass" }) // 優先権を自分へ
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: kirika.instanceId, effectId: "BSC28-CP02-e2" }) === null, "CP02-2：起動が通る")
    // 支払い確認・枝選択のどちらが出ても進める
    for (let i = 0; i < 4 && s.pendingChoice !== null; i++) {
        const opts = s.pendingChoice.options ?? []
        const branch = opts.find((o) => o.startsWith("2体以上"))
        if (branch !== undefined) {
            assert(opts.length === 1, "F8：詩姫2体では2体以上の枝だけが選択肢に出る")
            handleAction(s, "p1", { type: "resolveChoice", option: branch })
            break
        }
        handleAction(s, "p1", { type: "resolveChoice", option: opts[0]! })
    }
    assert(s.players.p1.reserve + s.players.p1.trashCores === reserveBefore, "CP02-2：1コストを支払った")
    assert(s.players.p2.field.combinedBraves.length === 0, "F9：相手の合体ブレイヴが場を離れた")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "F9：ホストは場に残る")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === BRAVE, "F9：ブレイヴはデッキの一番下に戻った")
    // ターンに1回：2回目は起動できない
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: kirika.instanceId, effectId: "BSC28-CP02-e2" })
    assert(err !== null, "CP02-2：同じターン2回目は使えない")
}

console.log("=== 3. F8 CP02-2：詩姫6体では4枝すべてから選べ、低い段も選べる（Q12091・Q12092）／詩姫1体では起動できない ===")
{
    const s = game("cp02-mode-6", true)
    const kirika = put(s, "p1", CP02, 2)
    const divas = Array.from({ length: 5 }, () => put(s, "p1", DIVA, 1))
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: divas[0]!.instanceId })
handleAction(s, "p2", { type: "pass" }) // 優先権を自分へ
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: kirika.instanceId, effectId: "BSC28-CP02-e2" }) === null, "CP02-2：詩姫6体で起動が通る")
    let sawFour = false
    for (let i = 0; i < 4 && s.pendingChoice !== null; i++) {
        const opts = s.pendingChoice.options ?? []
        const branch = opts.find((o) => o.startsWith("6体以上"))
        if (branch !== undefined) {
            sawFour = opts.length === 4
            handleAction(s, "p1", { type: "resolveChoice", option: branch })
            break
        }
        handleAction(s, "p1", { type: "resolveChoice", option: opts[0]! })
    }
    assert(sawFour, "F8：詩姫6体では2/3/4/6の4枝すべてが選択肢に出る")
    assert(s.players.p2.life === lifeBefore - 1, "CP02-2：6体以上の枝で相手ライフ1個をボイドに置いた")

    // 詩姫3体で低い段（2体以上）を選べる
    const s3 = game("cp02-mode-3-low", true)
    const kirika3 = put(s3, "p1", CP02, 2)
    const diva3 = put(s3, "p1", DIVA, 1)
    put(s3, "p1", DIVA, 1)
    const host3 = put(s3, "p2", HOST, 1)
    attachBrave(s3, "p2", host3, createInstance(BRAVE, s3.turn, 0))
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    handleAction(s3, "p1", { type: "attack", instanceId: diva3.instanceId })
handleAction(s3, "p2", { type: "pass" }) // 優先権を自分へ
    handleAction(s3, "p1", { type: "activateAbility", instanceId: kirika3.instanceId, effectId: "BSC28-CP02-e2" })
    let labels: string[] = []
    for (let i = 0; i < 4 && s3.pendingChoice !== null; i++) {
        const opts = s3.pendingChoice.options ?? []
        const branch = opts.find((o) => o.startsWith("2体以上"))
        if (branch !== undefined) {
            labels = opts
            handleAction(s3, "p1", { type: "resolveChoice", option: branch })
            break
        }
        handleAction(s3, "p1", { type: "resolveChoice", option: opts[0]! })
    }
    assert(labels.length === 2 && labels.some((o) => o.startsWith("3体以上")), "F8：詩姫3体では2・3体以上の2枝が出る（4・6は出ない）")
    assert(s3.players.p2.deck[s3.players.p2.deck.length - 1] === BRAVE, "CP02-2：条件を満たす低い段も選べる（Q12091）")

    // 詩姫1体（自身だけ）では起動できない
    const s1 = game("cp02-mode-1", true)
    const kirika1 = put(s1, "p1", CP02, 2)
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    handleAction(s1, "p1", { type: "attack", instanceId: kirika1.instanceId })
handleAction(s1, "p2", { type: "pass" }) // 優先権を自分へ
    const err = handleAction(s1, "p1", { type: "activateAbility", instanceId: kirika1.instanceId, effectId: "BSC28-CP02-e2" })
    assert(err !== null, "CP02-2：詩姫1体では発揮できない")
}

console.log("=== 4. CP02-2 残りの枝：3体以上（スピリット/ネクサス）・4体以上（アルティメット） ===")
{
    const s = game("cp02-mode-3-nexus", true)
    const kirika = put(s, "p1", CP02, 2)
    const diva = put(s, "p1", DIVA, 1)
    put(s, "p1", DIVA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: diva.instanceId })
handleAction(s, "p2", { type: "pass" }) // 優先権を自分へ
    handleAction(s, "p1", { type: "activateAbility", instanceId: kirika.instanceId, effectId: "BSC28-CP02-e2" })
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const opts = s.pendingChoice.options ?? []
        const branch = opts.find((o) => o.startsWith("3体以上"))
        if (branch !== undefined) {
            handleAction(s, "p1", { type: "resolveChoice", option: branch })
        } else if (s.pendingChoice.kind === "target") {
            handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
        } else {
            handleAction(s, "p1", { type: "resolveChoice", option: opts[0]! })
        }
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "CP02-2：3体以上の枝で相手スピリットがデッキ下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "CP02-2：デッキの一番下に戻っている")

    const s4 = game("cp02-mode-4-ult", true)
    const kirika4 = put(s4, "p1", CP02, 2)
    const divas4 = Array.from({ length: 3 }, () => put(s4, "p1", DIVA, 1))
    const ult = putUlt(s4, "p2", ULT, 1)
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    handleAction(s4, "p1", { type: "attack", instanceId: divas4[0]!.instanceId })
handleAction(s4, "p2", { type: "pass" }) // 優先権を自分へ
    handleAction(s4, "p1", { type: "activateAbility", instanceId: kirika4.instanceId, effectId: "BSC28-CP02-e2" })
    for (let i = 0; i < 6 && s4.pendingChoice !== null; i++) {
        const opts = s4.pendingChoice.options ?? []
        const branch = opts.find((o) => o.startsWith("4体以上"))
        if (branch !== undefined) {
            handleAction(s4, "p1", { type: "resolveChoice", option: branch })
        } else if (s4.pendingChoice.kind === "target") {
            handleAction(s4, "p1", { type: "resolveChoice", instanceId: ult.instanceId })
        } else {
            handleAction(s4, "p1", { type: "resolveChoice", option: opts[0]! })
        }
    }
    assert(s4.players.p2.field.ultimates.length === 0, "CP02-2：4体以上の枝で相手アルティメットがデッキ下に戻った")
    assert(s4.players.p2.deck[s4.players.p2.deck.length - 1] === ULT, "CP02-2：アルティメットはデッキの一番下に戻っている")
}

console.log("=== 5. X03：召喚時回復＋黄シンボル2つ追加／Lv2・自分のアタックステップは相手スピリットの効果を受けない ===")
{
    const s = game("x03-summon")
    const x03 = put(s, "p1", X03, 1, true)
    fireSummonTrigger(s, "p1", x03)
    assert(x03.isRested === false, "X03-1：召喚時に回復した")
    assert(instanceSymbolUnits(x03).length === 3, "X03-1：このターンの間、黄シンボル2つが追加された（計3）")

    const s2 = game("x03-immune")
    const x03lv2 = put(s2, "p1", X03, 3)
    const opp = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1 }, undefined, undefined, "spirit", undefined, undefined, opp.cardId, undefined, undefined, opp.instanceId)
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === x03lv2.instanceId), "X03-2：Lv2・自分のアタックステップは相手スピリットの効果を受けない")
    // 相手ターンでは受ける
    s2.turnPlayer = "p2"
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1 }, undefined, undefined, "spirit", undefined, undefined, opp.cardId, undefined, undefined, opp.instanceId)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === x03lv2.instanceId), "X03-2：相手のアタックステップでは効果を受ける")
}

console.log("=== 6. F10 X03-3【詩姫連鎖：3チーム以上】：3チーム以上で相手スピリットすべてブロックできない／2チームではできない ===")
{
    const cantBlock = (s: GameState, inst: CardInstance): boolean =>
        activeConstraints(s, "p2", inst).some((c) => c.type === "cantBlock")
    const s = game("x03-shiki-3")
    put(s, "p1", X03, 3) // Lv2・アブソリューツ
    put(s, "p1", C029, 1) // トワイライトゴシック
    put(s, "p1", C047, 1) // レジェンドール
    const opp = put(s, "p2", VANILLA, 1)
    const oppUlt = putUlt(s, "p2", ULT, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(cantBlock(s, opp), "F10：3チーム以上いる間、相手スピリットはブロックできない")
    assert(!cantBlock(s, oppUlt), "F10：相手アルティメットはブロックできる")

    // 2チームだけ（複数チーム持ちを含めても2体）では発揮しない（Q12083）
    const s2 = game("x03-shiki-2")
    put(s2, "p1", X03, 3) // アブソリューツ
    put(s2, "p1", C037, 1) // プリティアニマルズ/アブソリューツ
    put(s2, "p1", C029, 1) // トワイライトゴシック
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    refreshLevelAsOverrides(s2)
    assert(cantBlock(s2, opp2), "F10：2チーム持ちを含め3体で異なる3チームにできる組があれば発揮する")

    const s3 = game("x03-shiki-off")
    put(s3, "p1", X03, 3)
    put(s3, "p1", C037, 1)
    put(s3, "p1", C039, 1) // プリティアニマルズ（3体でも2チーム）
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    refreshLevelAsOverrides(s3)
    assert(!cantBlock(s3, opp3), "F10：3体いても異なるチームが2つだけでは発揮しない（Q12083）")

    const s4 = game("x03-shiki-lv1")
    put(s4, "p1", X03, 1) // Lv1
    put(s4, "p1", C029, 1)
    put(s4, "p1", C047, 1)
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    refreshLevelAsOverrides(s4)
    assert(!cantBlock(s4, opp4), "F10：Lv1では発揮しない")
}

console.log("=== 7. 029：召喚時コア3個以下を破壊／トワイライトゴシックすべてにアタック時コア1個破壊を与える ===")
{
    const s = game("c029")
    const sierra = put(s, "p1", C029, 1)
    const oppLow = put(s, "p2", VANILLA, 3)
    const oppHigh = put(s, "p2", VANILLA, 4)
    fireSummonTrigger(s, "p1", sierra)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "029-1：コア3個の相手スピリットを破壊した")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "029-1：コア4個は破壊しない")

    const s2 = game("c029-grant")
    const sierra2 = put(s2, "p1", C029, 1)
    const oppOne = put(s2, "p2", VANILLA, 1)
    const oppTwo = put(s2, "p2", VANILLA, 2)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    handleAction(s2, "p1", { type: "attack", instanceId: sierra2.instanceId })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppOne.instanceId), "029-2：与えられたアタック時でコア1個の相手スピリットを破壊した")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === oppTwo.instanceId), "029-2：コア2個は破壊しない")
}

console.log("=== 8. 037：【フレンド：3/4/5】アタック/ブロック時／Lv2チーム召喚でBP5000以下を破壊 ===")
{
    const s = game("c037-friend-attack")
    const muu = put(s, "p1", C037, 1)
    s.players.p1.deck.unshift(DIVA) // コスト3の詩姫
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: muu.instanceId })
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === DIVA)
    assert(summoned !== undefined && summoned.isRested === true, "037-1：アタック時【フレンド】でコスト3の詩姫を疲労状態で召喚した")

    const s2 = game("c037-friend-block")
    const muu2 = put(s2, "p1", C037, 1)
    const atk = put(s2, "p2", VANILLA, 1)
    s2.players.p1.deck.unshift(DIVA)
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p1", { type: "pass" })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "block", instanceId: muu2.instanceId })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === DIVA), "037-1：ブロック時【フレンド】でも召喚した")

    // 037-2：Lv2・自分のアタックステップにチーム持ちが効果で召喚されたとき
    const s3 = game("c037-e3", true)
    const muu3 = put(s3, "p1", C037, 3) // Lv2
    const oppLow = put(s3, "p2", VANILLA, 1) // BP1000
    const oppHigh = put(s3, "p2", HOST, 3) // BPは5000超
    s3.players.p1.deck.unshift("BSC28-035") // プリティアニマルズ/アブソリューツ・コスト3
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    handleAction(s3, "p1", { type: "attack", instanceId: muu3.instanceId })
    // フレンド確認→召喚→037-2の対象選択まで進める
    for (let i = 0; i < 8 && s3.pendingChoice !== null; i++) {
        const pc = s3.pendingChoice
        if (pc.kind === "target") {
            handleAction(s3, pc.pid, { type: "resolveChoice", instanceId: oppLow.instanceId })
        } else if (pc.kind === "card") {
            handleAction(s3, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else {
            handleAction(s3, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        }
    }
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === "BSC28-035"), "037-1：両チーム持ちコスト3の詩姫を召喚した")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "037-2：チーム持ちの効果召喚でBP5000以下の相手スピリットを破壊した（両チームでも1回）")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "037-2：BP5000超の相手スピリットは破壊しない")
}

console.log("=== 9. 039【マイユニット：1】／047 ペンタン召喚 ===")
{
    const s = game("c039")
    const fuga = put(s, "p1", C039, 1)
    put(s, "p1", DIVA, 1) // 回復状態の詩姫
    s.players.p1.trashCards.push(CP02) // 衣装を持つスピリットカード
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: fuga.instanceId })
    assert(s.players.p1.hand.includes(CP02), "039-1：右隣に並べてトラッシュの衣装スピリットカードを手札に戻した")

    const s2 = game("c047")
    const raquel = put(s2, "p1", C047, 1)
    s2.players.p1.deck.unshift(PENTAN)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    handleAction(s2, "p1", { type: "attack", instanceId: raquel.instanceId })
    const pentan = s2.players.p1.field.spirits.find((x) => x.cardId === PENTAN)
    assert(pentan !== undefined && pentan.isRested === true, "047-1：ペンタンをコストを支払わずに疲労状態で召喚した")

    const s3 = game("c047-miss")
    const raquel3 = put(s3, "p1", C047, 1)
    s3.players.p1.deck.unshift(VANILLA)
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    handleAction(s3, "p1", { type: "attack", instanceId: raquel3.instanceId })
    assert(s3.players.p1.trashCards.includes(VANILLA), "047-1：ペンタンでなければ残ったカードは破棄する")
}

console.log("すべてのチェックに合格しました 🎉（part1811）")
