// smoke パート2277（BSC35 u03：BSC35-031・035・036。部品 B35-4・B35-5・B35-6。issue #2505）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { resolveMagic } from "../../server/src/logic/EffectModules"

const C031 = "BSC35-031" // ［蠍座の歌姫］スピニア・スコール（黄・スピリット・コスト5・CoZ12）
const C035 = "BSC35-035" // スターフェス会場（黄・ネクサス・コスト3）
const C036 = "BSC35-036" // プロデューサーアルテミス（黄・創界神ネクサス・コスト3）
const C037 = "BSC35-037" // プロデューサーヘラ（黄・創界神ネクサス・コスト3）
const SOLO = "BSC35-002" // ［スターフェス］バンリ・ソラ（星麗・詩姫・【ソロパート】Lv2-3）
const DUET = "BSC35-008" // ［スターフェス］ジャンヌ・ドラニエス（星麗・詩姫・【デュエットパート】Lv2-3）
const SEIREI = "SD50-001" // ［スターライト学園制服］霧矢あおい（星麗・コスト3）
const COFFINA = "BSC33-034" // ［子フィンクスアイドル］コフィーナ（詩姫・アタック時に手札の詩姫をコストを払って召喚）
const CANT_SUMMON = "BS45-007" // 古龍エン・フレイバー（Lv2-3：相手の手札のコスト3/6/9は召喚/煌臨できない）
const NO_FREE = "BS44-005" // ゴッドシーカー・アルファレジオン（バースト以外で無償召喚できない）
const ONSTAGE = "BSC33-010" // ［学園制服］オージェリア・ディーン（詩姫・【オンステージ】）
const COSTUME = "BSC33-011" // ［要塞王子？］オージェリア・ディーン（詩姫・衣装・コスト6）
const BOUNCE_MAGIC = "BS01-146" // ドリームリボン（相手のスピリット1体を手札に戻す）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const MAGIC = "BS01-146" // ドリームリボン（コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C031).name === "［蠍座の歌姫］スピニア・スコール" && getCard(C031).team?.includes("CoZ12") === true, "031はCoZ12")
    assert(getCard(C035).name === "スターフェス会場" && getCard(C035).type === "nexus", "035はネクサス")
    assert(getCard(C036).name === "プロデューサーアルテミス" && getCard(C036).nexusKind === "grandwalker", "036は創界神ネクサス")
    assert(getCard(C037).name === "プロデューサーヘラ" && getCard(C037).nexusKind === "grandwalker", "037は創界神ネクサス")
    assert(getCard(SOLO).family.includes("星麗"), "SOLOは星麗")
    assert(getCard(SEIREI).family.includes("星麗"), "SEIREIは星麗")
    assert(getCard(COFFINA).family.includes("詩姫"), "COFFINAは詩姫")
    assert(getCard(COSTUME).cost === 6 && getCard(COSTUME).family.includes("詩姫"), "COSTUMEはコスト6の詩姫")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).nexusKind === "grandwalker") field.grandwalkers.push(inst)
    else if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoul(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

const yellowAdded = (inst: CardInstance): number => (inst.symbolsAddedContinuous ?? []).filter((c) => c === "yellow").length

console.log("=== 031-e1 動く: CoZ12のアタックで相手1体をBP-3000し、BP0で破壊する ===")
{
    const s = game("031-e1")
    const me = put(s, "p1", C031, 1) // Lv1
    const foe = put(s, "p2", VANILLA, 1) // BP1000 → BP-3000で0
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "031でアタック")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === foe.instanceId), "BP0になった相手は破壊された")
}

console.log("=== 031-e1 動かない: CoZ12でないスピリットのアタックでは発揮しない ===")
{
    const s = game("031-e1-no")
    put(s, "p1", C031, 1)
    const other = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "バニラでアタック")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === foe.instanceId), "相手は残る")
    assert(effectiveBp(s, "p2", foe) === 1000, "BPも下がらない")
}

console.log("=== 031-e2 動く: Lv3・自分のアタックステップに異なる名前のプロデューサー2つで黄シンボル+2（同名2つ目は数えない） ===")
{
    const s = game("031-e2")
    const me = put(s, "p1", C031, 4) // Lv3
    put(s, "p1", C036, 0)
    put(s, "p1", C036, 0) // 同名2つ目
    put(s, "p1", C037, 0)
    assert(yellowAdded(me) === 0, "メインステップでは追加されない")
    toAttackPhase(s)
    refreshLevelAsOverrides(s)
    assert(yellowAdded(me) === 2, `異なる名前2つぶん黄シンボル+2（実際: ${yellowAdded(me)}）`)
}

console.log("=== 031-e2 動かない: Lv2では追加されない／同名だけなら+1まで ===")
{
    const s = game("031-e2-lv2")
    const me = put(s, "p1", C031, 2) // Lv2
    put(s, "p1", C036, 0)
    put(s, "p1", C037, 0)
    toAttackPhase(s)
    refreshLevelAsOverrides(s)
    assert(yellowAdded(me) === 0, "Lv2では追加されない")

    const s2 = game("031-e2-same")
    const me2 = put(s2, "p1", C031, 4) // Lv3
    put(s2, "p1", C036, 0)
    put(s2, "p1", C036, 0)
    toAttackPhase(s2)
    refreshLevelAsOverrides(s2)
    assert(yellowAdded(me2) === 1, `同名2つでも+1まで（実際: ${yellowAdded(me2)}）`)
}

console.log("=== 035-e1 動く: 星麗がアタックしている間、相手のマジックのコスト+1 ===")
{
    const s = game("035-e1")
    put(s, "p1", C035, 0) // Lv1
    const attacker = put(s, "p1", SEIREI, 1)
    const before = effectiveCost(s, "p2", getCard(MAGIC))
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "星麗でアタック")
    const during = effectiveCost(s, "p2", getCard(MAGIC))
    assert(during === before + 1, `アタック中は相手マジック+1（${before} → ${during}）`)
}

console.log("=== 035-e1 動かない: 星麗でないスピリットのアタックでは+1されない ===")
{
    const s = game("035-e1-no")
    put(s, "p1", C035, 0)
    const attacker = put(s, "p1", VANILLA, 1)
    const before = effectiveCost(s, "p2", getCard(MAGIC))
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "バニラでアタック")
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === before, "コストは変わらない")
}

console.log("=== 035-e2 動く: Lv2で【ソロパート】を受けている自分のスピリットは相手の効果で手札/デッキに戻らない ===")
{
    const s = game("035-e2")
    put(s, "p1", C035, 1) // Lv2
    const solo = put(s, "p1", SOLO, 2) // Lv2【ソロパート】
    putSoul(s, "p1", solo)
    resolveMagic(s, "p2", BOUNCE_MAGIC, "flash", solo.instanceId)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === solo.instanceId), "手札に戻らない")
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "return", to: "deckTop", count: 1, filter: { nameContains: "バンリ・ソラ" } })
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === solo.instanceId), "デッキにも戻らない")
}

console.log("=== 035-e2 動く: 【デュエットパート】を受けている側も戻らない ===")
{
    const s = game("035-e2-duet")
    put(s, "p1", C035, 1) // Lv2
    const duet = put(s, "p1", DUET, 3) // Lv2【デュエットパート】
    putSoul(s, "p1", duet)
    resolveMagic(s, "p2", BOUNCE_MAGIC, "flash", duet.instanceId)
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === duet.instanceId), "デュエットパート受けでも手札に戻らない")
}

console.log("=== 035-e2 動かない: 与え側のソウルコアが無ければ戻る／Lv1では戻る ===")
{
    const s = game("035-e2-no-soul")
    put(s, "p1", C035, 1) // Lv2
    const solo = put(s, "p1", SOLO, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    resolveMagic(s, "p2", BOUNCE_MAGIC, "flash", solo.instanceId)
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === solo.instanceId), "ソウルコアが無ければ手札に戻る")

    const s2 = game("035-e2-lv1")
    put(s2, "p1", C035, 0) // Lv1
    const solo2 = put(s2, "p1", SOLO, 2)
    putSoul(s2, "p1", solo2)
    resolveMagic(s2, "p2", BOUNCE_MAGIC, "flash", solo2.instanceId)
    assert(!s2.players.p1.field.spirits.some((i) => i.instanceId === solo2.instanceId), "Lv1では手札に戻る")
}

console.log("=== 036-e1 動く: 相手のアタックステップのフラッシュにコア4個でこのバトルの間ライフが減らない ===")
{
    const s = game("036-e1")
    const gw = put(s, "p1", C036, 4)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    toAttackPhase(s)
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    // フラッシュの優先権が相手側にある間はパスさせる
    for (let guard = 0; guard < 4; guard++) {
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BSC35-036-e1" })
        if (err === null) break
        assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    }
    assert(gw.cores === 0, `コア4個をボイドに置いた（実際: ${gw.cores}）`)
    const lifeBefore = s.players.p1.life
    assert(act(s, "p1", { type: "takeLife" }) === null || s.players.p1.life === lifeBefore, "ライフを受ける")
    assert(s.players.p1.life === lifeBefore, "このバトルの間ライフは減らない")
}

console.log("=== 036-e2 動く: Lv2・自分のアタックステップに詩姫がコストを払って効果召喚するとき相手スピリットの効果が働かない（Q23689） ===")
{
    const s = game("036-e2-paid")
    put(s, "p1", C036, 1) // Lv2
    const coffina = put(s, "p1", COFFINA, 1)
    put(s, "p2", CANT_SUMMON, 3) // Lv2：コスト3は召喚できない
    s.players.p1.hand = [COSTUME] // コスト6の詩姫
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: coffina.instanceId }) === null, "コフィーナでアタック")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "コストを払う効果召喚が通る")
}

console.log("=== 036-e2 動く: 無償の効果召喚（オンステージ）でも相手の無償召喚禁止が働かない ===")
{
    const s = game("036-e2-free")
    put(s, "p1", C036, 1) // Lv2
    const onstage = put(s, "p1", ONSTAGE, 1)
    put(s, "p2", NO_FREE, 1)
    s.players.p1.hand = [COSTUME]
    toAttackPhase(s)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: onstage.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `オンステージが通る: ${err}`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "無償召喚された")
}

console.log("=== 036-e2 動かない: Lv1では相手の召喚禁止が働く ===")
{
    const s = game("036-e2-lv1")
    put(s, "p1", C036, 0) // Lv1
    const coffina = put(s, "p1", COFFINA, 1)
    put(s, "p2", CANT_SUMMON, 3)
    s.players.p1.hand = [COSTUME]
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: coffina.instanceId }) === null, "コフィーナでアタック")
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "Lv1では召喚できない")
}

console.log("=== 036-e2 動かない: 自分のメインステップの効果召喚では止まらない ===")
{
    const s = game("036-e2-main")
    put(s, "p1", C036, 1) // Lv2
    const coffina = put(s, "p1", COFFINA, 1)
    put(s, "p2", CANT_SUMMON, 3)
    s.players.p1.hand = [COSTUME]
    // メインステップで詩姫の効果によるコストを払う召喚を直接解決する（アタックステップ限定の確認）
    resolveAction(s, "p1", coffina, {
        type: "moveCards",
        from: "hand",
        dest: "summon",
        pay: "cost",
        count: 1,
        pick: { cardType: "spirit", family: "詩姫" },
    })
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "メインステップでは召喚禁止が働いて召喚できない")
}

console.log("=== 036-e2 動かない: すでに発揮している期間つき召喚禁止は止めない（Q23690） ===")
{
    const s = game("036-e2-timed")
    put(s, "p1", C036, 1) // Lv2
    const coffina = put(s, "p1", COFFINA, 1)
    s.players.p1.hand = [COSTUME]
    resolveAction(s, "p2", null, {
        type: "timedEffect",
        content: [{ type: "playerRule", rule: { type: "noSummonByEffectForPid", cardTypes: ["spirit"] } }],
        duration: "turn",
        side: "opponent",
    })
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: coffina.instanceId }) === null, "コフィーナでアタック")
    assert(!s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "すでに発揮している禁止では召喚できない")
}

console.log("=== 036-e2 動かない: 召喚完了後は相手効果が働く（召喚時効果封じ Q23691） ===")
{
    const s = game("036-e2-after")
    put(s, "p1", C036, 1) // Lv2
    const onstage = put(s, "p1", ONSTAGE, 1)
    put(s, "p2", "CB02-049", 1) // ホエーモン：相手の『このスピリットの召喚時』効果は発揮されない
    s.players.p1.hand = [COSTUME]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA] // 衣装の召喚時（相手手札3枚につき1ドロー）が働けば手札が増える
    toAttackPhase(s)
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: onstage.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `オンステージが通る: ${err}`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "召喚自体はできる")
    assert(s.players.p1.hand.length === handBefore, "召喚時効果は相手の封じで発揮しない（ドローなし）")
}

console.log("=== 036-e2 動かない: 通常の召喚には働かない（相手の召喚禁止がそのまま効く） ===")
{
    const s = game("036-e2-normal")
    put(s, "p1", C036, 1) // Lv2
    put(s, "p2", CANT_SUMMON, 3)
    s.players.p1.hand = [COSTUME]
    toAttackPhase(s)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err !== null || !s.players.p1.field.spirits.some((i) => i.cardId === COSTUME), "通常召喚は禁止のまま")
}

console.log("すべてのチェックに合格しました 🎉（part2277）")
