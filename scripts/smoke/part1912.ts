// smoke パート1912（BS42 u04：煌臨編 段3 黄11枚・BS42-048, 049, 050, 053, 055, 056, 058, 060, CP02, RV009, RV010。#1982）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS42_PLAN_yellow.md
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C048 = "BS42-048" // 不思議王国ダム＆ディー（黄・コスト2・四道）
const C049 = "BS42-049" // 不思議王国トランプの兵隊（黄・コスト2・四道/歌鳥/漂精）
const C050 = "BS42-050" // 勇輝天使ジニエル（黄・コスト3・輝属/天霊）
const C053 = "BS42-053" // 勇輝天使クレシェール（黄・コスト4・輝属/天霊）
const C055 = "BS42-055" // 不思議王国 白の女王（黄・コスト4・四道/氷姫）
const C056 = "BS42-056" // 不思議王国チェシャーキャット（黄・コスト5・四道/想獣）
const C058 = "BS42-058" // 不思議王国バンダースナッチ（黄・コスト6・四道/想獣）
const C060 = "BS42-060" // 天使ルミエル（黄・コスト7・天霊）
const CP02 = "BS42-CP02" // 輝石十二晶 十一月姫 万霊カグラ（黄・コスト6・誕晶神/神皇）
const RV009 = "BS42-RV009" // 天使オリフィア（黄・コスト3・天霊）
const RV010 = "BS42-RV010" // 大天使ララファエル（黄・コスト6・天霊）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const BLUE1 = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・BP1000・効果なし）
const ACCEL_TENREI = "BS40-046" // 天使ビビビエル（黄・コスト3・天霊・アクセル持ち）
const BUSOU = "BS42-042" // 秩序軍オール・リフレクシオン（白・コスト5・武装）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C048).name === "不思議王国ダム＆ディー" && getCard(C048).family.includes("四道"), "048")
    assert(getCard(C049).name === "不思議王国トランプの兵隊" && getCard(C049).cost === 2, "049")
    assert(getCard(C050).name === "勇輝天使ジニエル" && getCard(C050).family.includes("天霊"), "050")
    assert(getCard(C053).name === "勇輝天使クレシェール" && getCard(C053).cost === 4, "053")
    assert(getCard(C055).name === "不思議王国 白の女王" && getCard(C055).family.includes("四道"), "055")
    assert(getCard(C056).name === "不思議王国チェシャーキャット" && getCard(C056).cost === 5, "056")
    assert(getCard(C058).name === "不思議王国バンダースナッチ" && getCard(C058).cost === 6, "058")
    assert(getCard(C060).name === "天使ルミエル" && getCard(C060).family.includes("天霊"), "060")
    assert(getCard(CP02).name === "輝石十二晶 十一月姫 万霊カグラ" && getCard(CP02).family.includes("誕晶神"), "CP02")
    assert(getCard(RV009).name === "天使オリフィア" && getCard(RV009).cost === 3, "RV009")
    assert(getCard(RV010).name === "大天使ララファエル" && getCard(RV010).cost === 6, "RV010")
    assert(getCard(VANILLA).effects.length === 0 && getCard(ACCEL_TENREI).family.includes("天霊"), "補助カード")
    const counts: Record<string, number> = {
        [C048]: 2, [C049]: 2, [C050]: 1, [C053]: 1, [C055]: 2, [C056]: 2,
        [C058]: 1, [C060]: 4, [CP02]: 4, [RV009]: 3, [RV010]: 2,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function coresForLv(cardId: string, lv: number): number {
    const found = getCard(cardId).levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

console.log("=== 1. BS42-048（e1 アクセル アタック/ブロックできない / e2 アクセル BP-7000破壊） ===")
{
    const s = game("048-e1", "main")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C048]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-048-e1" }) === null, "048-e1アクセル使用")
    assert(timedHas(s, opp, "cantAttack") && timedHas(s, opp, "cantBlock"), "048-e1: このターンの間アタック/ブロックできない")
    assert(s.players.p1.tegamoto.includes(C048), "048-e1: 発揮後にオープンして手元へ")

    const s2 = game("048-e2", "main")
    const opp2 = put(s2, "p2", VANILLA, 1) // BP1000
    s2.players.p1.hand = [C048]
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-048-e2" }) === null, "048-e2アクセル使用")
    assert(!s2.players.p2.field.spirits.includes(opp2), "048-e2: BP-7000でBP0になったスピリットを破壊")
    assert(s2.players.p1.tegamoto.includes(C048), "048-e2: 発揮後に手元へ")
    // 動かない: BP0にならなければ破壊しない
    const s3 = game("048-e2-big", "main")
    const big = put(s3, "p2", C060, coresForLv(C060, 3)) // BP9000
    s3.players.p1.hand = [C048]
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-048-e2" }) === null, "048-e2アクセル使用2")
    assert(s3.players.p2.field.spirits.includes(big) && effectiveBp(s3, "p2", big) === 2000, "048-e2: BP-7000は掛かるが破壊しない")
}

console.log("=== 2. BS42-049（e1 アクセル 3枚オープンして上か下へ / e2 Lv2相手破壊時手札へ戻れる） ===")
{
    const s = game("049-e1", "main")
    s.players.p1.deck = [VANILLA, BLUE1, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [C049]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-049-e1" }) === null, "049-e1アクセル使用")
    assert(s.players.p1.deck.length === 5 && s.players.p1.trashCards.length === 0, "049-e1: オープンした3枚はデッキの上か下だけに戻る")
    assert(s.players.p1.tegamoto.includes(C049), "049-e1: 発揮後に手元へ")

    const s2 = game("049-e2", "main")
    const sp = put(s2, "p1", C049, coresForLv(C049, 2))
    destroySpirit(s2, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(C049) && !s2.players.p1.trashCards.includes(C049), "049-e2: 相手による破壊時、手札に戻る（非対話は戻るを選ぶ）")
    // 動かない: Lv1では戻らない
    const s3 = game("049-e2-lv1", "main")
    const sp3 = put(s3, "p1", C049, coresForLv(C049, 1))
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.players.p1.trashCards.includes(C049) && !s3.players.p1.hand.includes(C049), "049-e2: Lv1では手札に戻らない")
    // 動かない: 自分の効果で破壊されたとき
    const s4 = game("049-e2-own", "main")
    const sp4 = put(s4, "p1", C049, coresForLv(C049, 2))
    destroySpirit(s4, "p1", sp4.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s4.players.p1.trashCards.includes(C049), "049-e2: 自分の破壊では手札に戻らない")
}

console.log("=== 3. BS42-050（e1 召喚時 天霊/誕晶神を手札へ、誕晶神なら1ドロー） ===")
{
    const s = game("050-tanjin", "main")
    s.players.p1.deck = [CP02, VANILLA, VANILLA, BLUE1] // 誕晶神
    s.players.p1.hand = [C050]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "050を召喚")
    assert(s.players.p1.hand.includes(CP02), "050-e1: 誕晶神スピリットカードを手札に加えた")
    assert(s.players.p1.hand.includes(BLUE1), "050-e1: 誕晶神を加えたので1枚ドロー")
    assert(s.players.p1.trashCards.length === 2, "050-e1: 残りは破棄")
    // 天霊だけならドローしない
    const s2 = game("050-tenrei", "main")
    s2.players.p1.deck = [ACCEL_TENREI, VANILLA, VANILLA, BLUE1]
    s2.players.p1.hand = [C050]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "050を召喚2")
    assert(s2.players.p1.hand.includes(ACCEL_TENREI) && !s2.players.p1.hand.includes(BLUE1), "050-e1: 天霊を加えただけではドローしない")
    // 対象が無ければ全部破棄
    const s3 = game("050-none", "main")
    s3.players.p1.deck = [VANILLA, VANILLA, VANILLA, BLUE1]
    s3.players.p1.hand = [C050]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "050を召喚3")
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.length === 3, "050-e1: 対象が無ければ残りすべて破棄")
}

console.log("=== 4. BS42-053（e1 アタック時 BP-4000破壊、誕晶神がいれば2ドローできる） ===")
{
    const s = game("053-e1")
    const atk = put(s, "p1", C053, coresForLv(C053, 1))
    put(s, "p1", CP02, coresForLv(CP02, 1)) // 誕晶神
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "053アタック")
    assert(!s.players.p2.field.spirits.includes(opp), "053-e1: BP-4000でBP0になったスピリットを破壊")
    assert(s.players.p1.hand.length === 2, "053-e1: 誕晶神がいるので2枚ドロー（非対話は引くを選ぶ）")
    // 動かない: 誕晶神がいなければドローしない
    const s2 = game("053-no-tanjin")
    const atk2 = put(s2, "p1", C053, coresForLv(C053, 1))
    const opp2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "053アタック2")
    assert(!s2.players.p2.field.spirits.includes(opp2) && s2.players.p1.hand.length === 0, "053-e1: 誕晶神がいなければドローしない")
    // 動かない: 破壊できなければドローしない
    const s3 = game("053-no-destroy")
    const atk3 = put(s3, "p1", C053, coresForLv(C053, 1))
    put(s3, "p1", CP02, coresForLv(CP02, 1))
    const big = put(s3, "p2", C060, coresForLv(C060, 3)) // BP9000
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "053アタック3")
    assert(s3.players.p2.field.spirits.includes(big) && s3.players.p1.hand.length === 0, "053-e1: 破壊しなければドローしない")
}

console.log("=== 5. BS42-055（e1 アクセル Lv1/Lv2すべてアタックできない / e2 召喚時 同名以外の四道を手札へ） ===")
{
    const s = game("055-e1", "main")
    const lv1 = put(s, "p2", VANILLA, coresForLv(VANILLA, 1))
    const lv2 = put(s, "p2", VANILLA, coresForLv(VANILLA, 2))
    const lv3 = put(s, "p2", VANILLA, coresForLv(VANILLA, 3))
    s.players.p1.hand = [C055]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-055-e1" }) === null, "055-e1アクセル使用")
    assert(timedHas(s, lv1, "cantAttack") && timedHas(s, lv2, "cantAttack"), "055-e1: Lv1/Lv2の相手スピリットすべてアタックできない")
    assert(!timedHas(s, lv3, "cantAttack"), "055-e1: Lv3には掛からない")
    assert(s.players.p1.tegamoto.includes(C055), "055-e1: 発揮後に手元へ")

    const s2 = game("055-e2", "main")
    s2.players.p1.trashCards = [C055, C048, VANILLA]
    s2.players.p1.hand = [C055]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "055を召喚")
    assert(s2.players.p1.hand.includes(C048), "055-e2: 同名以外の四道スピリットカードを手札に戻す")
    assert(s2.players.p1.trashCards.includes(C055), "055-e2: 同名カードは戻さない")
    // 動かない: 同名しか無ければ戻さない
    const s3 = game("055-e2-none", "main")
    s3.players.p1.trashCards = [C055]
    s3.players.p1.hand = [C055]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "055を召喚2")
    assert(s3.players.p1.hand.length === 0 && s3.players.p1.trashCards.includes(C055), "055-e2: 対象が無ければ何も戻らない")
}

console.log("=== 6. BS42-056（e1 召喚時 四道とアクセル1枚ずつ / e2 Lv2 手元四道2枚以上でブロックされない） ===")
{
    const s = game("056-e1", "main")
    s.players.p1.deck = [C048, ACCEL_TENREI, VANILLA, VANILLA, VANILLA, BLUE1]
    s.players.p1.hand = [C056]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "056を召喚")
    assert(s.players.p1.hand.includes(C048), "056-e1: 四道スピリットカードを手札に加えた")
    assert(s.players.p1.hand.includes(ACCEL_TENREI), "056-e1: アクセルを持つスピリットカードを手札に加えた")
    assert(s.players.p1.trashCards.length === 3, "056-e1: 残りは破棄")

    const s2 = game("056-e2")
    const atk = put(s2, "p1", C056, coresForLv(C056, 2))
    s2.players.p1.tegamoto = [C048, C055] // 四道スピリットカード2枚
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "056アタック")
    assert(timedHas(s2, atk, "unblockable"), "056-e2: 手元に四道が2枚以上あるのでブロックされない")
    // 動かない: 手元1枚では付かない
    const s3 = game("056-e2-one")
    const atk3 = put(s3, "p1", C056, coresForLv(C056, 2))
    s3.players.p1.tegamoto = [C048]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "056アタック2")
    assert(!timedHas(s3, atk3, "unblockable"), "056-e2: 手元四道1枚ではブロックされる")
    // 動かない: Lv1では付かない
    const s4 = game("056-e2-lv1")
    const atk4 = put(s4, "p1", C056, coresForLv(C056, 1))
    s4.players.p1.tegamoto = [C048, C055]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "056アタック3")
    assert(!timedHas(s4, atk4, "unblockable"), "056-e2: Lv1ではブロックされる")
}

console.log("=== 7. BS42-058（e1 アクセル 相手すべてBP-6000、BP0すべて破壊） ===")
{
    const s = game("058-e1", "main")
    const a = put(s, "p2", VANILLA, 1) // BP1000
    const b = put(s, "p2", BLUE1, 1) // BP1000
    const big = put(s, "p2", C060, coresForLv(C060, 3)) // BP9000
    s.players.p1.hand = [C058]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-058-e1" }) === null, "058-e1アクセル使用")
    assert(!s.players.p2.field.spirits.includes(a) && !s.players.p2.field.spirits.includes(b), "058-e1: BP0になった相手スピリットすべてを破壊")
    assert(s.players.p2.field.spirits.includes(big) && effectiveBp(s, "p2", big) === 3000, "058-e1: BP-6000は全員に掛かる")
    assert(s.players.p1.tegamoto.includes(C058), "058-e1: 発揮後に手元へ")
}

console.log("=== 8. BS42-060（e1 煌臨：天霊＆コスト4以上 / e2 煌臨時 / e3 アタック時 トラッシュ天霊を煌臨元に追加でブロックされない / e4 煌臨中Lv2アタック時 煌臨元1枚につきドロー） ===")
{
    const s = game("060-e1-e2")
    const cheap = put(s, "p1", C050, coresForLv(C050, 1)) // 天霊・コスト3
    const host = put(s, "p1", C053, coresForLv(C053, 1)) // 天霊・コスト4
    s.players.p1.trashCards = [C050]
    s.players.p1.hand = [C060]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cheap.instanceId }) !== null, "060-e1: コスト4未満には煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "060-e1: 天霊コスト4以上に煌臨")
    assert(host.cardId === C060, "重なった")
    assert(host.kourinOrigins?.includes(C050) === true && host.kourinOrigins?.includes(C053) === true, "060-e2: トラッシュの天霊を煌臨元カードとして追加")
    assert(timedHas(s, host, "unblockable"), "060-e2: このターンの間ブロックされない")
    // 動かない: トラッシュに天霊が無ければブロックされない効果は付かない
    const s2 = game("060-e2-none")
    const host2 = put(s2, "p1", C053, coresForLv(C053, 1))
    s2.players.p1.hand = [C060]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "060を煌臨2")
    assert(!timedHas(s2, host2, "unblockable"), "060-e2: 追加できなければブロックされる")

    const s3 = game("060-e3-e4")
    const atk = put(s3, "p1", C060, coresForLv(C060, 2), [C053, C050])
    s3.players.p1.trashCards = [ACCEL_TENREI]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "060アタック")
    assert(atk.kourinOrigins?.includes(ACCEL_TENREI) === true, "060-e3: アタック時もトラッシュ天霊を煌臨元に追加")
    assert(timedHas(s3, atk, "unblockable"), "060-e3: ブロックされない")
    // e4: 煌臨中Lv2、煌臨元2枚ぶんドロー（追加が無い場面で数える）
    const s3b = game("060-e4")
    const atk3b = put(s3b, "p1", C060, coresForLv(C060, 2), [C053, C050])
    assert(handleAction(s3b, "p1", { type: "attack", instanceId: atk3b.instanceId }) === null, "060アタック（e4）")
    assert(s3b.players.p1.hand.length === 2, "060-e4: 煌臨元カード1枚につき1枚ドロー")
    // 動かない: Lv1ではドローしない
    const s4 = game("060-e4-lv1")
    const atk4 = put(s4, "p1", C060, coresForLv(C060, 1), [C053, C050])
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "060アタック2")
    assert(s4.players.p1.hand.length === 0, "060-e4: Lv1ではドローしない")
}

console.log("=== 9. BS42-CP02（e1 煌封印 / e2 破壊されず＋条件無視 / e4 輝石奥義・天 黄のみ3つ以上でLv1/Lv2からブロックされない） ===")
{
    // e1+e3: 条件（武装/神銃）に合わない042も重ねられ、ソウルコアをライフに置ける
    const s = game("cp02-e1-e3", "attack", true)
    const host = put(s, "p1", CP02, coresForLv(CP02, 1))
    s.players.p1.hand = [BUSOU]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "CP02-e3: 煌臨元になるとき条件を無視できる")
    assert(s.pendingChoice?.options?.join("/") === "トラッシュに置く/ライフに置く", "CP02-e1: 煌封印の置き先を聞かれる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "ライフに置く" }) === null, "ライフを選ぶ")
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life" && s.players.p1.life === 6, "CP02-e1: ソウルコアをライフに置いた")
    assert(host.cardId === BUSOU && host.kourinOrigins?.[0] === CP02, "重なった")

    // e2: 効果で破壊されない（自分の効果でも）
    const s2 = game("cp02-e2", "main")
    const sp2 = put(s2, "p1", CP02, coresForLv(CP02, 1))
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.field.spirits.includes(sp2), "CP02-e2: 相手の効果で破壊されない")
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 }, undefined, ["yellow"], "spirit")
    assert(s2.players.p1.field.spirits.includes(sp2), "CP02-e2: 自分の効果でも破壊されない")

    // e4: 黄シンボルのみ3つ以上（CP02＋050＋053）でアタックすると自分のスピリットすべてがLv1/Lv2からブロックされない
    const s3 = game("cp02-e4")
    const atk = put(s3, "p1", CP02, coresForLv(CP02, 1))
    const ally = put(s3, "p1", C050, coresForLv(C050, 1))
    put(s3, "p1", C053, coresForLv(C053, 1))
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "CP02アタック")
    assert(timedHas(s3, atk, "unblockable") && timedHas(s3, ally, "unblockable"), "CP02-e4: 自分のスピリットすべてブロックされない効果を得る")
    // 動かない: 黄シンボル2つでは発揮しない
    const s4 = game("cp02-e4-two")
    const atk4 = put(s4, "p1", CP02, coresForLv(CP02, 1))
    put(s4, "p1", C050, coresForLv(C050, 1))
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "CP02アタック2")
    assert(!timedHas(s4, atk4, "unblockable"), "CP02-e4: 黄シンボル3つ未満では発揮しない")
    // 動かない: 他色シンボルがあると発揮しない
    const s5 = game("cp02-e4-mixed")
    const atk5 = put(s5, "p1", CP02, coresForLv(CP02, 1))
    put(s5, "p1", C050, coresForLv(C050, 1))
    put(s5, "p1", C053, coresForLv(C053, 1))
    put(s5, "p1", VANILLA, 1) // 赤シンボル
    assert(handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "CP02アタック3")
    assert(!timedHas(s5, atk5, "unblockable"), "CP02-e4: 黄シンボルのみでなければ発揮しない")
}

console.log("=== 10. BS42-RV009（e1 大天使召喚でライフ＋1ターン1回 / e2 相手破壊時 / e3 相手消滅時） ===")
{
    const s = game("rv009-e1", "main")
    put(s, "p1", RV009, coresForLv(RV009, 1))
    s.players.p1.hand = [RV010, RV010]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "大天使ララファエルを召喚")
    assert(s.players.p1.life === 6, "RV009-e1: ボイドからコア1個をライフに置く")
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "大天使をもう1体召喚")
    assert(s.players.p1.life === 6, "RV009-e1: ターンに1回しか使えない")
    // 動かない: 大天使を含まないスピリットの召喚では起きない
    const s2 = game("rv009-e1-none", "main")
    put(s2, "p1", RV009, coresForLv(RV009, 1))
    s2.players.p1.hand = [C050]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "天使ジニエルを召喚")
    assert(s2.players.p1.life === 5, "RV009-e1: 大天使でなければライフは増えない")

    const s3 = game("rv009-e2", "main")
    const sp3 = put(s3, "p1", RV009, coresForLv(RV009, 1))
    destroySpirit(s3, "p1", sp3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.players.p1.life === 6, "RV009-e2: 相手による破壊時、ライフにコア1個")
    const s4 = game("rv009-e3", "main")
    const sp4 = put(s4, "p1", RV009, coresForLv(RV009, 1))
    resolveAction(s4, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "one", count: 1 }, undefined, ["red"], "spirit")
    assert(!s4.players.p1.field.spirits.includes(sp4), "相手のコア除去で消滅した")
    assert(s4.players.p1.life === 6, "RV009-e3: 相手による消滅時、ライフにコア1個")
    // 動かない: 自分の効果で破壊されたとき
    const s5 = game("rv009-e2-own", "main")
    const sp5 = put(s5, "p1", RV009, coresForLv(RV009, 1))
    destroySpirit(s5, "p1", sp5.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s5.players.p1.life === 5, "RV009-e2: 自分の破壊ではライフは増えない")
}

console.log("=== 11. BS42-RV010（e1 天霊アタック時 BP-6000、BP0ならデッキの上 / e2 Lv2 大天使に重ねるときデッキの上か下） ===")
{
    const s = game("rv010-e1")
    put(s, "p1", RV010, coresForLv(RV010, 1))
    const attacker = put(s, "p1", C050, coresForLv(C050, 1)) // 天霊
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p2.deck = [BLUE1, VANILLA]
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "天霊アタック")
    assert(!s.players.p2.field.spirits.includes(opp), "RV010-e1: BP0になった相手スピリットは場を離れる")
    assert(s.players.p2.deck[0] === VANILLA && !s.players.p2.trashCards.includes(VANILLA), "RV010-e1: 破壊でなくデッキの上に戻す")
    // 動かない: BP0にならなければ戻さない
    const s2 = game("rv010-e1-big")
    put(s2, "p1", RV010, coresForLv(RV010, 1))
    const attacker2 = put(s2, "p1", C050, coresForLv(C050, 1))
    const big = put(s2, "p2", C060, coresForLv(C060, 3)) // BP9000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "天霊アタック2")
    assert(s2.players.p2.field.spirits.includes(big) && effectiveBp(s2, "p2", big) === 3000, "RV010-e1: BP-6000は掛かるが戻さない")
    // 動かない: 天霊でないスピリットのアタックでは起きない
    const s3 = game("rv010-e1-non-tenrei")
    put(s3, "p1", RV010, coresForLv(RV010, 1))
    const attacker3 = put(s3, "p1", VANILLA, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId }) === null, "地竜アタック")
    assert(s3.players.p2.field.spirits.includes(opp3) && effectiveBp(s3, "p2", opp3) === 1000, "RV010-e1: 天霊でなければBP-6000も起きない")

    // e2: Lv2のRV010がいる状態で大天使（RV010自身）へ060を重ねると、相手スピリットをデッキの上か下へ
    const s4 = game("rv010-e2")
    const watcher = put(s4, "p1", RV010, coresForLv(RV010, 2))
    const host = put(s4, "p1", RV010, coresForLv(RV010, 1)) // 大天使・天霊コスト6
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.players.p2.deck = [BLUE1, VANILLA]
    s4.players.p1.hand = [C060]
    openOwnFlash(s4)
    assert(handleAction(s4, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "060を大天使に煌臨")
    assert(host.cardId === C060, "重なった")
    assert(!s4.players.p2.field.spirits.includes(opp4), "RV010-e2: 相手スピリット1体をデッキの上か下に戻す")
    assert(s4.players.p2.deck[0] === VANILLA || s4.players.p2.deck[s4.players.p2.deck.length - 1] === VANILLA, "RV010-e2: デッキの上か下にある")
    void watcher
    // 動かない: Lv1では戻さない
    const s5 = game("rv010-e2-lv1")
    put(s5, "p1", RV010, coresForLv(RV010, 1))
    const host5 = put(s5, "p1", RV010, coresForLv(RV010, 1))
    const opp5 = put(s5, "p2", VANILLA, 1)
    s5.players.p1.hand = [C060]
    openOwnFlash(s5)
    assert(handleAction(s5, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host5.instanceId }) === null, "060を大天使に煌臨2")
    assert(s5.players.p2.field.spirits.includes(opp5), "RV010-e2: Lv1では戻さない")
}

console.log("すべてのチェックに合格しました 🎉（part1912）")
