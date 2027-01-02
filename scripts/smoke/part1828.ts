// smoke パート1828（BSC26 u02：F1 指定アタック最高BP時BP+ および全9枚の効果確認）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const C011 = "BSC26-011" // デストロイア（飛翔体）（赤・コスト5）
const C012 = "BSC26-012" // シン・ゴジラ（第3形態）（赤・コスト6）
const C013 = "BSC26-013" // 魔海獣ダガーラ（赤・コスト6・バニラ・Lv1 BP12000）
const C014 = "BSC26-014" // 宇宙超魔獣デスギドラ（赤・コスト7）
const C015 = "BSC26-015" // ゴジラ［1989］（赤・コスト7・Lv1 BP7000・Lv3 BP12000）
const C016 = "BSC26-016" // 魔王八岐大蛇（赤・コスト8）
const C043 = "BSC26-043" // シン・ゴジラの侵攻（赤・ネクサス・コスト4）
const C047 = "BSC26-047" // シン・ゴジラ撃退作戦（赤・マジック・コスト5）
const CX01 = "BSC26-X01" // シン・ゴジラ（第4形態）（赤・コスト12・Lv1 BP15000・Lv3 BP30000）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）
const GREEN_SP = "BS01-066" // スタッグローブ（緑・コスト4・Lv1 BP3000）
const NEXUS_T = "BS01-099" // 百識の谷（赤・ネクサス）
const DEST_FULL = "BSC19-X03" // デストロイア（完全体）（赤/紫・コスト10）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C011).name === "デストロイア（飛翔体）" && getCard(C011).cost === 5, "C011はデストロイア（飛翔体）")
    assert(getCard(C012).name === "シン・ゴジラ（第3形態）" && getCard(C012).cost === 6, "C012はシン・ゴジラ（第3形態）")
    assert(getCard(C013).name === "魔海獣ダガーラ" && getCard(C013).effects.length === 0, "C013はバニラ")
    assert(getCard(C014).name === "宇宙超魔獣デスギドラ" && getCard(C014).cost === 7, "C014は宇宙超魔獣デスギドラ")
    assert(getCard(C015).deckName === "ゴジラ［1989］" && getCard(C015).cost === 7, "C015はゴジラ［1989］")
    assert(getCard(C016).name === "魔王八岐大蛇" && getCard(C016).cost === 8, "C016は魔王八岐大蛇")
    assert(getCard(C043).name === "シン・ゴジラの侵攻" && getCard(C043).type === "nexus", "C043はネクサス")
    assert(getCard(C047).name === "シン・ゴジラ撃退作戦" && getCard(C047).type === "magic", "C047はマジック")
    assert(getCard(CX01).name === "シン・ゴジラ（第4形態）" && getCard(CX01).cost === 12, "CX01はシン・ゴジラ（第4形態）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(GREEN_SP).name === "スタッグローブ" && getCard(GREEN_SP).colors.includes("green"), "GREEN_SPは緑")
    assert(getCard(DEST_FULL).name === "デストロイア（完全体）" && getCard(DEST_FULL).cost === 10, "DEST_FULLはコスト10")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttack(s: GameState): void {
    handleAction(s, s.turnPlayer, { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入った")
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i += 1) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) break
    }
}

console.log("=== 1. F1: BSC26-015 最もBPの高い相手スピリットを指定アタックでBP+10000（動く） ===")
{
    const s = game("f1-highest")
    const godzilla = putSpirit(s, "p1", C015, 1) // Lv1 BP7000
    const high = putSpirit(s, "p2", C013, 1) // Lv1 BP12000（最高BP）
    putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000
    toAttack(s)
    const err = handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId, targetSpiritInstanceId: high.instanceId })
    assert(err === null, `最高BP指定アタック成功: ${String(err)}`)
    assert(effectiveBp(s, "p1", godzilla) === 17000, `最高BP指定でBP7000+10000=17000 (実際: ${effectiveBp(s, "p1", godzilla)})`)
    passFlash(s)
    assert(s.players.p2.field.spirits.every((x) => x.instanceId !== high.instanceId), "BP17000でBP12000をバトル破壊")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === godzilla.instanceId), "ゴジラ生存")
    assert(effectiveBp(s, "p1", godzilla) === 7000, "バトル終了後にBP+10000が切れる")
}

console.log("=== 2. F1: 同値最高BPが複数いる場合でもどちらを指定してもBP+10000（動く） ===")
{
    const s = game("f1-tie")
    const godzilla = putSpirit(s, "p1", C015, 1) // Lv1 BP7000
    putSpirit(s, "p2", C013, 1) // BP12000
    const high2 = putSpirit(s, "p2", C013, 1) // BP12000（同値最高）
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    toAttack(s)
    const err = handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId, targetSpiritInstanceId: high2.instanceId })
    assert(err === null, `同値最高BP指定成功: ${String(err)}`)
    assert(effectiveBp(s, "p1", godzilla) === 17000, `同値最高BPでもBP+10000 (実際: ${effectiveBp(s, "p1", godzilla)})`)
}

console.log("=== 3. F1: 2番目に高いBPの相手を指定アタックではBP+しない（動かない） ===")
{
    const s = game("f1-not-highest")
    const godzilla = putSpirit(s, "p1", C015, 1) // Lv1 BP7000
    putSpirit(s, "p2", C013, 1) // BP12000（最高）
    const low = putSpirit(s, "p2", VANILLA, 1) // BP1000（2番目）
    toAttack(s)
    const err = handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId, targetSpiritInstanceId: low.instanceId })
    assert(err === null, `低BP指定アタック成功: ${String(err)}`)
    assert(effectiveBp(s, "p1", godzilla) === 7000, `最高BP以外を指定したらBP+しない (実際: ${effectiveBp(s, "p1", godzilla)})`)
}

console.log("=== 4. F1: 通常アタックで最高BPにブロックされてもBP+しない（動かない） ===")
{
    const s = game("f1-normal-attack")
    const godzilla = putSpirit(s, "p1", C015, 1) // Lv1 BP7000
    const high = putSpirit(s, "p2", C013, 1) // BP12000
    toAttack(s)
    const err = handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId })
    assert(err === null, `通常アタック成功: ${String(err)}`)
    assert(effectiveBp(s, "p1", godzilla) === 7000, "通常アタック宣言時はBP+しない")
    passFlash(s)
    declareBlock(s, "p2", high.instanceId)
    assert(effectiveBp(s, "p1", godzilla) === 7000, "最高BPにブロックされてもBP+しない")
}

console.log("=== 5. BSC26-015-e2: Lv3アタック時BP比べで相手スピリットだけ破壊したら追加1体破壊 ===")
{
    const s = game("015-e2")
    const godzilla = putSpirit(s, "p1", C015, 5) // Lv3 BP12000
    const target = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const extra = putSpirit(s, "p2", C013, 1) // 追加破壊される対象
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId, targetSpiritInstanceId: target.instanceId })
    passFlash(s)
    assert(s.players.p2.field.spirits.length === 0, `BP比べ勝利でextraも破壊される (残: ${s.players.p2.field.spirits.length})`)
    assert(s.players.p2.trashCards.includes(extra.cardId), "extraがトラッシュにある")
}

console.log("=== 6. BSC26-011-e1 & e2: 手札無償召喚＋Lv2破壊時コスト支払い召喚 ===")
{
    const s = game("011-both")
    const ally = putSpirit(s, "p1", C011, 3) // Lv2 デストロイア（飛翔体）
    s.players.p1.hand = [C011, DEST_FULL] // 手札に飛翔体（e1用）と完全体（e2用、コスト10）
    s.players.p1.reserve = 15
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C011), "e1で手札の飛翔体が無償召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DEST_FULL), "e2で手札の完全体がコスト支払い召喚された")
    assert(s.players.p1.reserve < 15, "e2はコストを支払っている")
}

console.log("=== 7. BSC26-012-e1 & e2: メイン起動で自身破壊→第4形態無償召喚／Lv2アタック時破壊で回復 ===")
{
    // e1 動かない：手札にシン・ゴジラ（第4形態）が無いと起動できない
    const sNo = game("012-e1-no")
    const s3No = putSpirit(sNo, "p1", C012, 1)
    sNo.players.p1.hand = [VANILLA]
    const errNo = handleAction(sNo, "p1", { type: "activateAbility", instanceId: s3No.instanceId, effectId: "BSC26-012-e1" })
    assert(errNo !== null || sNo.players.p1.field.spirits.some((x) => x.instanceId === s3No.instanceId), "第4形態が手札に無ければ不発")

    // e1 動く
    const s1 = game("012-e1-ok")
    const s3 = putSpirit(s1, "p1", C012, 1)
    s1.players.p1.hand = [CX01]
    const err1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: s3.instanceId, effectId: "BSC26-012-e1" })
    assert(err1 === null, `e1起動成功: ${String(err1)}`)
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === CX01), "シン・ゴジラ（第4形態）が無償召喚された")
    assert(s1.players.p1.field.spirits.every((x) => x.instanceId !== s3.instanceId), "第3形態は破壊された")

    // e2 動く：Lv2アタック時にBP5000以下を破壊して回復
    const s2 = game("012-e2-ok")
    const s3Atk = putSpirit(s2, "p1", C012, 2) // Lv2
    putSpirit(s2, "p2", VANILLA, 1) // BP1000
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: s3Atk.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "BP5000以下の相手を破壊")
    assert(!s3Atk.isRested, "破壊コストで第3形態が回復した")
}

console.log("=== 8. BSC26-014-e1, e2, e3: バースト召喚・召喚時2択破壊・ギドラ赤シンボル+1 ===")
{
    const s = game("014-all")
    s.players.p1.hand = [C014]
    placeBurst(s, "p1", C014)
    putSpirit(s, "p2", GREEN_SP, 1) // 緑 BP3000
    putSpirit(s, "p2", VANILLA, 1) // 赤 BP1000
    // ライフ減少でバースト発動→召喚→召喚時（e2）発火
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putSpirit(s, "p2", C013, 1)
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    const des = s.players.p1.field.spirits.find((x) => x.cardId === C014)
    assert(des !== undefined, "e1バーストでデスギドラが召喚された")
    assert(s.players.p2.field.spirits.length < 3, "e2召喚時効果で相手スピリットが破壊された")

    // e3: Lv2自分のアタックステップで「ギドラ」に赤シンボル+1
    s.turnPlayer = "p1"
    s.phase = "main"
    des!.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    const symMain = instanceSymbolCount(des!)
    toAttack(s)
    const symAtk = instanceSymbolCount(des!)
    assert(symAtk === symMain + 1, `e3でアタックステップに赤シンボル+1 (${symMain} -> ${symAtk})`)
}

console.log("=== 9. BSC26-016-e1 & e2: 召喚時8体+ネクサス8つ同時破壊／Lv3アタック時BP8000以上破壊 ===")
{
    const s = game("016-all")
    putSpirit(s, "p2", VANILLA, 1) // BP1000 (<=6000)
    putSpirit(s, "p2", C013, 1) // BP12000 (>=8000)
    putNexus(s, "p2", NEXUS_T, 0)
    s.players.p1.hand = [C016]
    s.players.p1.reserve = 15
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 4 }) // Lv3召喚
    assert(err === null, `魔王八岐大蛇召喚成功: ${String(err)}`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === C013, "e1でBP6000以下だけ破壊")
    assert(s.players.p2.field.nexuses.length === 0, "e1で相手ネクサスも同時破壊")

    const orochi = s.players.p1.field.spirits.find((x) => x.cardId === C016)!
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: orochi.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "e2でBP8000以上の相手スピリットを破壊")
}

console.log("=== 10. BSC26-043-e1a, e1b, e2: ドロー+1後1枚破棄（Q23624:2枚配置で3枚ドロー後2枚破棄）＆シン・ゴジラ回復 ===")
{
    // Q23624: 2枚配置時は先に3枚ドローしてから2枚破棄
    const s = game("043-draw")
    putNexus(s, "p1", C043, 0)
    putNexus(s, "p1", C043, 0)
    s.players.p1.hand = []
    const deckBefore = s.players.p1.deck.length
    runTurnStart(s) // start -> core -> draw -> refresh -> main
    assert(s.players.p1.deck.length === deckBefore - 3, `2枚配置で先に3枚ドロー (山札減: ${deckBefore - s.players.p1.deck.length})`)
    assert(s.players.p1.hand.length === 1, `3枚ドロー後2枚破棄で手札1枚 (実際: ${s.players.p1.hand.length})`)
    assert(s.players.p1.trashCards.length === 2, `手札2枚が破棄された (実際: ${s.players.p1.trashCards.length})`)

    // e2 動く：トラッシュにシン・ゴジラ2枚→デッキ下に戻して回復
    const s2 = game("043-e2-ok")
    putNexus(s2, "p1", C043, 2) // Lv2
    const sg = putSpirit(s2, "p1", C012, 1) // Lv1（自身のe2は不発）
    s2.players.p1.trashCards = [C012, CX01]
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: sg.instanceId })
    assert(!sg.isRested, "e2でトラッシュのシン・ゴジラ2枚をデッキ下に戻して回復")
    assert(s2.players.p1.trashCards.length === 0, "トラッシュの2枚が戻された")

    // e2 動かない：トラッシュにシン・ゴジラが1枚しか無い
    const s3 = game("043-e2-no")
    putNexus(s3, "p1", C043, 2) // Lv2
    const sg3 = putSpirit(s3, "p1", C012, 1)
    s3.players.p1.trashCards = [C012]
    toAttack(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: sg3.instanceId })
    assert(sg3.isRested, "トラッシュ1枚ではコスト不足で回復しない")
    assert(s3.players.p1.trashCards.length === 1, "トラッシュの1枚は戻されない")
}

console.log("=== 11. BSC26-047-e1: 通常BP合計5000／ゴジラがいればBP合計15000 ===")
{
    // ゴジラなし：BP12000は破壊できず、BP1000だけ破壊
    const s1 = game("047-no-godzilla")
    putSpirit(s1, "p2", C013, 1) // BP12000
    putSpirit(s1, "p2", VANILLA, 1) // BP1000
    s1.players.p1.hand = [C047]
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `047使用成功（ゴジラなし）: ${String(err1)}`)
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.cardId === C013, "ゴジラなしはBP合計5000まで")

    // 相手にゴジラがいる場合でもBP合計15000まで破壊
    const s2 = game("047-with-godzilla")
    putSpirit(s2, "p2", C015, 1) // 相手のゴジラ［1989］BP7000
    putSpirit(s2, "p2", C015, 1) // 相手のゴジラ［1989］BP7000（合計14000<=15000）
    s2.players.p1.hand = [C047]
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `047使用成功（ゴジラあり）: ${String(err2)}`)
    assert(s2.players.p2.field.spirits.length === 0, "相手のゴジラでも条件達成しBP合計15000まで2体破壊")
}

console.log("=== 12. BSC26-X01-e1, e2, e3: アタック時BP15000／相手アタック時自BP以下破壊／Lv3耐性 ===")
{
    const s = game("x01-all")
    const sg4 = putSpirit(s, "p1", CX01, 6) // Lv3 BP30000
    putSpirit(s, "p2", C013, 1) // BP12000
    putSpirit(s, "p2", GREEN_SP, 1) // BP3000（合計15000）
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: sg4.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "X01-e1でBP合計15000まで破壊")
    passFlash(s)
    takeLifeAndResolve(s, "p2")

    // e2: 相手のアタックステップ、相手のスピリットがアタックしたとき自BP以下破壊
    s.turnPlayer = "p2"
    s.phase = "main"
    const oppAtk = putSpirit(s, "p2", C013, 1) // BP12000 <= 30000
    toAttack(s)
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "X01-e2で相手アタック時にBP30000以下を破壊")

    // e3: Lv3で相手のブレイヴ/ネクサス/マジックの効果を受けない（スピリットの効果は受ける）
    assert(boardResistanceAgainst(s, "p1", sg4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "brave", sourceColors: ["red"] }) !== null, "X01-e3: 相手ブレイヴ耐性")
    assert(boardResistanceAgainst(s, "p1", sg4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus", sourceColors: ["red"] }) !== null, "X01-e3: 相手ネクサス耐性")
    assert(boardResistanceAgainst(s, "p1", sg4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] }) !== null, "X01-e3: 相手マジック耐性")
    assert(boardResistanceAgainst(s, "p1", sg4, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === null, "X01-e3: 相手スピリットの効果は受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1828）")
