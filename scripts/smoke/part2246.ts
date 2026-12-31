// smoke パート2246（CB10-038・CB12-028 と部品 F1012-14/F1012-33 killerFilter+alsoOnVanish / F1012-32 globalConstraint.unnegatable）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { coreIntakeRefused } from "../../shared/rules/coreIntake"

const C038 = "CB10-038" // 仮面ライダーディープスペクター（紫・コスト8・Lv1:1/7000 Lv2:2/10000 Lv3:5/13000）
const C028 = "CB12-028" // 殺人ゲーム“ゲゲル”（紫・ネクサス・コスト2・Lv1:0 Lv2:7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const ESAL = "BS15-015" // 吸血令嬢エサルフリーダ（紫・コスト5・夜族・Lv2:相手ネクサスのLvコスト+1）
const DAGUBA = "CB12-015" // ン・ダグバ・ゼバ ［2］（紫・コスト9・夜族/究極・召喚時:相手スピリット全てコア2個除去）
const GOOMA = "CB12-012" // ズ・ゴオマ・グ 究極体（紫・コスト6・夜族/究極体）
const ULT_ZU = "BS24-063" // アルティメット・ズ・ガイン（紫・アルティメット・新生/魔影・夜族なし）
const KAMOONE = "BS20-049" // カモオネ（青・コスト4・アタック時:ボイドからコア1個を自ネクサスへ）
const HOKORA = "BS23-072" // 戒めの天空の祠（青・ネクサス・coreIntakeSelfOnly 無効化可）
const ACCEL_CARD = "BS42-XX01" // 紫・フラッシュ【アクセル：コスト3(2)】相手スピリット/アルティメットのコア1個をリザーブへ
const CHANGE_CARD = "CB08-006" // 赤・フラッシュ【チェンジ：コスト5(赤3)】BP10000以下の相手スピリット1体破壊
const POISON = "BS01-129" // ポイズンシュート（紫・フラッシュマジック：スピリット1体のコア1個をリザーブへ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C038).name === "仮面ライダーディープスペクター" && getCard(C038).cost === 8, "CB10-038 確認")
    assert(getCard(C028).name === "殺人ゲーム“ゲゲル”" && getCard(C028).type === "nexus", "CB12-028 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA 確認")
    assert(getCard(ESAL).family.includes("夜族") && !["ズ・", "メ・", "ゴ・", "ン・"].some((p) => getCard(ESAL).name.includes(p)), "ESAL 確認")
    assert(getCard(DAGUBA).family.includes("夜族") && getCard(DAGUBA).name.includes("ン・"), "DAGUBA 確認")
    assert(getCard(GOOMA).family.includes("夜族") && getCard(GOOMA).name.includes("ズ・"), "GOOMA 確認")
    assert(getCard(ULT_ZU).type === "ultimate" && !getCard(ULT_ZU).family.includes("夜族") && getCard(ULT_ZU).name.includes("ズ・"), "ULT_ZU 確認")
    assert(getCard(KAMOONE).name === "カモオネ", "KAMOONE 確認")
    assert(getCard(HOKORA).type === "nexus", "HOKORA 確認")
    assert(getCard(ACCEL_CARD).type === "spirit" && getCard(ACCEL_CARD).flash === true, "ACCEL_CARD 確認")
    assert(getCard(CHANGE_CARD).type === "spirit" && getCard(CHANGE_CARD).flash === true, "CHANGE_CARD 確認")
    assert(getCard(POISON).type === "magic" && getCard(POISON).flash === true, "POISON 確認")
}

function ok(err: string | null, msg: string): void {
    assert(err === null, `${msg} (err=${String(err)})`)
}

function makeGame(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putKourin038(s: GameState, pid: PlayerId, cores: number): CardInstance {
    const inst = putSpirit(s, pid, C038, cores)
    inst.kourinOrigins = [ESAL]
    return inst
}

function passFlashAll(s: GameState): void {
    while (s.isFlashTiming) {
        ok(handleAction(s, s.priorityPlayer, { type: "pass" }), "フラッシュパス")
    }
}

console.log("=== 1. CB10-038 動く：自分のスピリットのアタック（BP比べ）で破壊 → 相手ライフ-1 ===")
{
    const s = makeGame("cb10-038-battle")
    putKourin038(s, "p1", 2) // 煌臨中・Lv2
    const attacker = putSpirit(s, "p1", ESAL, 1) // BP3000
    const blocker = putSpirit(s, "p2", VANILLA, 1) // BP1000
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    ok(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタック宣言")
    passFlashAll(s)
    ok(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }), "ブロック宣言")
    passFlashAll(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "BP比べで相手スピリット破壊")
    assert(s.players.p2.life === lifeBefore - 1, `BP比べ破壊でライフ-1 (期待:${lifeBefore - 1} 実際:${s.players.p2.life})`)
}

console.log("=== 2. CB10-038 動く：自分のスピリットの効果で破壊 → 相手ライフ-1（＆アタック時1ドロー） ===")
{
    const s = makeGame("cb10-038-effect-destroy")
    const sp038 = putKourin038(s, "p1", 2) // 煌臨中・Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    const handBefore = s.players.p1.hand.length
    // CB10-038 のアタック時効果で疲労状態の相手スピリット破壊＋1ドロー → ライフ-1
    ok(handleAction(s, "p1", { type: "attack", instanceId: sp038.instanceId }), "CB10-038 アタック宣言")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "効果で相手スピリット破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "破壊できたので1ドロー")
    assert(s.players.p2.life === lifeBefore - 1, `効果破壊でライフ-1 (期待:${lifeBefore - 1} 実際:${s.players.p2.life})`)
}

console.log("=== 3. CB10-038 動く：自分のスピリットの効果のコア除去で消滅 → 相手ライフ-1 ===")
{
    const s = makeGame("cb10-038-vanish")
    const sp038 = putKourin038(s, "p1", 2) // 煌臨中・Lv2
    const opp = putSpirit(s, "p2", VANILLA, 2)
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p1", sp038, { type: "removeCores", from: ["spirit"], side: "opponent", count: 2 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "コア除去で相手スピリット消滅")
    assert(s.players.p2.life === lifeBefore - 1, `効果消滅でライフ-1 (期待:${lifeBefore - 1} 実際:${s.players.p2.life})`)
}

console.log("=== 4. CB10-038 動かない：【アクセル】で消滅（Q29491） ===")
{
    const s = makeGame("cb10-038-accel")
    putKourin038(s, "p1", 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [ACCEL_CARD]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    ok(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタック宣言")
    ok(handleAction(s, "p2", { type: "pass" }), "p2 フラッシュパス")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-XX01-e1", paySources: [] }), "【アクセル】使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "【アクセル】で相手スピリット消滅")
    assert(s.players.p2.life === lifeBefore, `Q29491: 【アクセル】消滅ではライフ減らない (期待:${lifeBefore} 実際:${s.players.p2.life})`)
}

console.log("=== 5. CB10-038 動かない：【チェンジ】で破壊（Q29491） ===")
{
    const s = makeGame("cb10-038-change")
    putKourin038(s, "p1", 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CHANGE_CARD]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    ok(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタック宣言")
    ok(handleAction(s, "p2", { type: "pass" }), "p2 フラッシュパス")
    ok(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-006-e1", paySources: [] }), "【チェンジ】使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "【チェンジ】で相手スピリット破壊")
    assert(s.players.p2.life === lifeBefore, `Q29491: 【チェンジ】破壊ではライフ減らない (期待:${lifeBefore} 実際:${s.players.p2.life})`)
}

console.log("=== 6. CB10-038 動かない：マジックで消滅（Q29491） ===")
{
    const s = makeGame("cb10-038-magic")
    putKourin038(s, "p1", 2)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [POISON]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    const lifeBefore = s.players.p2.life
    ok(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }), "アタック宣言")
    ok(handleAction(s, "p2", { type: "pass" }), "p2 フラッシュパス")
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySources: [] }), "ポイズンシュート使用")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "マジックで相手スピリット消滅")
    assert(s.players.p2.life === lifeBefore, `Q29491: マジック消滅ではライフ減らない (期待:${lifeBefore} 実際:${s.players.p2.life})`)
}

console.log("=== 7. CB10-038 動かない：相手のターン・煌臨していないとき・Lv1 ===")
{
    // 相手のターン（アタックステップ中）
    const s1 = makeGame("cb10-038-opp-turn")
    const sp038 = putKourin038(s1, "p1", 2)
    putSpirit(s1, "p2", VANILLA, 1)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const life1 = s1.players.p2.life
    resolveAction(s1, "p1", sp038, { type: "destroy", count: 1 })
    assert(s1.players.p2.life === life1, `相手のターンでは減らない (実際:${s1.players.p2.life})`)

    // 煌臨していないとき（自分のアタックステップ中）
    const s2 = makeGame("cb10-038-no-kourin")
    const raw038 = putSpirit(s2, "p1", C038, 2) // kourinOrigins なし
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    const life2 = s2.players.p2.life
    resolveAction(s2, "p1", raw038, { type: "destroy", count: 1 })
    assert(s2.players.p2.life === life2, `煌臨していないときは減らない (実際:${s2.players.p2.life})`)

    // Lv1 のとき（自分のアタックステップ中・煌臨中）
    const s3 = makeGame("cb10-038-lv1")
    const lv1 = putKourin038(s3, "p1", 1) // 煌臨中だが Lv1
    putSpirit(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    const life3 = s3.players.p2.life
    resolveAction(s3, "p1", lv1, { type: "destroy", count: 1 })
    assert(s3.players.p2.life === life3, `Lv1 では減らない (実際:${s3.players.p2.life})`)
}

console.log("=== 8. CB12-028 Q23821：Lv1 のコアが要るときは配置できない ===")
{
    const s = makeGame("cb12-028-q23821")
    // 相手に Lv2 エサルフリーダ（相手のネクサスの Lv コスト +1 → Lv1 が 1 コア必要になる）
    putSpirit(s, "p2", ESAL, 3)
    s.players.p1.hand = [C028]
    const err0 = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySources: [], cores: 0 })
    assert(err0 !== null, "Q23821: コア0個では Lv1 を満たせず配置できない")
    const err1 = handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySources: [], cores: 1 })
    assert(err1 !== null, "Q23821: コア1個以上は置けないため配置できない")
    assert(s.players.p1.field.nexuses.length === 0, "CB12-028 が配置されていないこと")

    // 対比：エサルフリーダが Lv1 なら Lv1 コスト 0 のままなので配置できる
    s.players.p2.field.spirits[0]!.cores = 1
    refreshLevelAsOverrides(s)
    ok(handleAction(s, "p1", { type: "setNexus", handIndex: 0, paySources: [], cores: 0 }), "Lv1 コスト 0 なら配置できる")
    assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.field.nexuses[0]!.cardId === C028, "CB12-028 が配置されたこと")
}

console.log("=== 9. CB12-028 Q23822：ほかの効果でコアを置けない＆効果無効化されても制限が残る ===")
{
    const s = makeGame("cb12-028-q23822")
    const gegeru = putNexus(s, "p1", C028, 0)
    const hokora = putNexus(s, "p1", HOKORA, 0)
    const kamoone = putSpirit(s, "p1", KAMOONE, 1)

    // 通常状態：両方とも coreIntakeSelfOnly でコアを置けない
    assert(coreIntakeRefused(gegeru, kamoone.instanceId), "CB12-028 は他効果でコアを置けない")
    assert(coreIntakeRefused(hokora, kamoone.instanceId), "BS23-072 も通常は他効果でコアを置けない")

    // 効果を無効にする効果を受けた状態
    gegeru.timedEffectsDisabled = true
    hokora.timedEffectsDisabled = true

    assert(coreIntakeRefused(gegeru, kamoone.instanceId), "Q23822: 効果無効化されても CB12-028 のコア制限が残る")
    assert(!coreIntakeRefused(hokora, kamoone.instanceId), "対比：unnegatable 無しの BS23-072 は効果無効化でコアを置けるようになる")

    // 実際に他効果でコアを置こうとしても、CB12-028 には置かれず BS23-072 にだけ置かれる
    resolveAction(s, "p1", kamoone, { type: "placeCores", from: "void", to: "nexus", count: 1 })
    assert(gegeru.cores === 0, `Q23822: 効果無効化中でも他効果で CB12-028 にコアが置かれない (実際:${gegeru.cores})`)
    assert(hokora.cores === 1, `対比：BS23-072 にはコアが置かれる (実際:${hokora.cores})`)

    // 効果無効化中でも相手の効果を受けない耐性が残る
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "destroy", nexus: "only", all: true })
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === gegeru.instanceId), "Q23822: 効果無効化中でも相手の通常破壊を受けない")
}

console.log("=== 10. CB12-028 Q23824：「防げない」効果では疲労・破壊される ===")
{
    const s = makeGame("cb12-028-q23824")
    const gegeru = putNexus(s, "p1", C028, 0)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)

    // 通常の相手効果では疲労・破壊されない
    resolveAction(s, "p2", oppSp, { type: "exhaust", nexus: "only", all: true })
    assert(!gegeru.isRested, "通常の相手効果では疲労しない")
    resolveAction(s, "p2", oppSp, { type: "destroy", nexus: "only", all: true })
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === gegeru.instanceId), "通常の相手効果では破壊されない")

    // 「防げない」効果では疲労される
    resolveAction(s, "p2", oppSp, { type: "exhaust", nexus: "only", all: true, pierce: { stoppedOnlyBy: [] } })
    assert(gegeru.isRested, "Q23824: 「防げない」効果では疲労する")

    // 「防げない」効果では破壊される
    resolveAction(s, "p2", oppSp, { type: "destroy", nexus: "only", all: true, pierce: { stoppedOnlyBy: [] } })
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === gegeru.instanceId), "Q23824: 「防げない」効果では破壊される")
}

console.log("=== 11. CB12-028-e2 動く：該当スピリットが2体を同時に消滅させたら2個置かれる ===")
{
    const s = makeGame("cb12-028-e2-two-vanish")
    const gegeru = putNexus(s, "p1", C028, 0)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [DAGUBA]
    // ン・ダグバ・ゼバ［2］を召喚 → 召喚時効果で相手スピリット2体を同時に消滅 → CB12-028 にコア2個
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "ン・ダグバ・ゼバ召喚")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリット2体が同時に消滅")
    assert(gegeru.cores === 2, `2体同時消滅でコア2個置かれる (期待:2 実際:${gegeru.cores})`)
}

console.log("=== 12. CB12-028-e2 動く：該当スピリットが相手のアルティメットを破壊しても1個置かれる ===")
{
    const s = makeGame("cb12-028-e2-ult-target")
    const gegeru = putNexus(s, "p1", C028, 0)
    const gooma = putSpirit(s, "p1", GOOMA, 1) // 夜族＆「ズ・」含む
    const oppUlt = putSpirit(s, "p2", ULT_ZU, 1)
    resolveAction(s, "p1", gooma, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(!s.players.p2.field.ultimates.some((sp) => sp.instanceId === oppUlt.instanceId), "相手アルティメット破壊")
    assert(gegeru.cores === 1, `相手アルティメット破壊でもコア1個置かれる (期待:1 実際:${gegeru.cores})`)
}

console.log("=== 13. CB12-028-e2 動かない：名前が合わない夜族・夜族でない個体では置かない ===")
{
    // 名前が合わない「夜族」（吸血令嬢エサルフリーダ）
    const s1 = makeGame("cb12-028-e2-wrong-name")
    const gegeru1 = putNexus(s1, "p1", C028, 0)
    const esal = putSpirit(s1, "p1", ESAL, 1)
    putSpirit(s1, "p2", VANILLA, 1)
    resolveAction(s1, "p1", esal, { type: "destroy", count: 1 })
    assert(gegeru1.cores === 0, `名前が合わない夜族では置かない (実際:${gegeru1.cores})`)

    // 名前は「ズ・」を含むが「夜族」でない個体（アルティメット・ズ・ガイン）
    const s2 = makeGame("cb12-028-e2-no-yozoku")
    const gegeru2 = putNexus(s2, "p1", C028, 0)
    const ultZu = putSpirit(s2, "p1", ULT_ZU, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p1", ultZu, { type: "destroy", count: 1 })
    assert(gegeru2.cores === 0, `夜族でない個体では置かない (実際:${gegeru2.cores})`)
}

console.log("=== 14. CB12-028-e3：相手のスタートステップに6個では払えない／7個払うと5個まで ===")
{
    // コア6個（Lv1）では誘発しない
    const s1 = makeGame("cb12-028-e3-6cores", true)
    const gegeru1 = putNexus(s1, "p1", C028, 6)
    const life1 = s1.players.p2.life
    endTurn(s1) // p2 のターン開始（スタートステップ）
    assert(s1.pendingChoice === null, "コア6個ではスタートステップ効果が誘発しない")
    assert(gegeru1.cores === 6 && s1.players.p2.life === life1, "コアもライフも変化しない")

    // コア7個（Lv2）で7個払い、相手のライフから5個まで（ここでは3個を選択）をリザーブに置く
    const s2 = makeGame("cb12-028-e3-7cores-upto", true)
    const gegeru2 = putNexus(s2, "p1", C028, 7)
    s2.players.p2.life = 5
    const trashBefore = s2.players.p1.trashCores
    const resBefore = s2.players.p2.reserve
    endTurn(s2)
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "コア7個で相手のスタートステップに選択が出る")
    const optTrigger = s2.pendingChoice?.options?.find((o) => !o.includes("発揮しない") && !o.includes("置かない"))
    assert(optTrigger !== undefined, `発揮する選択肢があること: ${JSON.stringify(s2.pendingChoice?.options)}`)
    ok(handleAction(s2, "p1", { type: "resolveChoice", option: optTrigger! }), "7個トラッシュ送りを選択")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "ライフ減少数の選択が出ること")
    const opt3 = s2.pendingChoice?.options?.find((o) => o.includes("3"))
    assert(opt3 !== undefined, `3個を選ぶ選択肢があること: ${JSON.stringify(s2.pendingChoice?.options)}`)
    ok(handleAction(s2, "p1", { type: "resolveChoice", option: opt3! }), "3個を選択")
    assert(gegeru2.cores === 0, `CB12-028 のコア7個がトラッシュへ (実際:${gegeru2.cores})`)
    assert(s2.players.p1.trashCores === trashBefore + 7, `自分のトラッシュ+7 (期待:${trashBefore + 7} 実際:${s2.players.p1.trashCores})`)
    assert(s2.players.p2.life === 2, `相手ライフ 5→2 (実際:${s2.players.p2.life})`)
    // コアステップの+1個とライフからの+3個で計+4
    assert(s2.players.p2.reserve === resBefore + 4, `相手リザーブ+3(＋コアステップ+1) (期待:${resBefore + 4} 実際:${s2.players.p2.reserve})`)

    // 非対話（オート）で7個払うと最大5個すべてリザーブへ
    const s3 = makeGame("cb12-028-e3-7cores-auto", false)
    const gegeru3 = putNexus(s3, "p1", C028, 7)
    s3.players.p2.life = 5
    endTurn(s3)
    assert(gegeru3.cores === 0, "オートでコア7個支払い")
    assert(s3.players.p2.life === 0, `オートで相手ライフ5個すべて減る (実際:${s3.players.p2.life})`)
}


console.log("=== CB10-038 の《煌臨》：紫・コスト5以上に重ね、煌臨時に疲労状態の相手を破壊する ===")
{
    const s = makeGame("cb10-038-kourin")
    s.players.p1.soulCore = { zone: "reserve" }
    const base = putSpirit(s, "p1", ESAL, 2) // 紫・コスト5
    const red = putSpirit(s, "p1", VANILLA, 2)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.hand = [C038]
    ok(handleAction(s, "p1", { type: "nextPhase" }), "アタックステップへ")
    ok(handleAction(s, "p1", { type: "attack", instanceId: red.instanceId }), "アタック")
    if (s.priorityPlayer !== "p1") ok(handleAction(s, "p2", { type: "pass" }), "相手のフラッシュをパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: red.instanceId }) !== null, "条件に合わないスピリットには重ねられない")
    ok(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }), "《煌臨》できる")
    assert(base.cardId === C038 && base.kourinOrigins?.length === 1, "重なっている")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p1.hand.length === 1, "煌臨時に破壊して1枚ドローする")
}

console.log("すべてのチェックに合格しました 🎉（part2246）")
