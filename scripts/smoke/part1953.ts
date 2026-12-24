// smoke パート1953（BSC30 u04：003・011・012・X03。部品 F30-3・7・8・9・14・15＋BS43-RV028代わり支払いの【超強襲】対応）
// 設計: docs/design/BSC30_PARTS.md / BSC30_PLAN.md。Q12116・Q12128・Q12130〜Q12134・Q12157〜Q12160・Q7115
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    enableSoulCore,
    endTurn,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    resolveMagic,
    runTurnStart,
    spiritHasKeyword,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C003 = "BSC30-003" // 口寄せ恐龍 須帝羅號（赤緑・コスト8・忍風/地竜）
const C011 = "BSC30-011" // 機巧忍者ウラカゲ（白・コスト5・機巧/忍風/武装）
const C012 = "BSC30-012" // サトリモンキ（黄・コスト3・妖戒）
const X03 = "BSC30-X03" // 源氏将軍ムリョウ（白・コスト8・主君/機巧/武装）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const NINPU = "BS31-025" // 甲蛾忍ホッパ（緑・コスト1・忍風）
const WHITE5 = "SD01-025" // 鎧装獣スコール（白・コスト5）
const WHITE4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4）
const RED5 = "BS05-006" // 城塞龍メガロン（赤・コスト5）
const WHITE_MAGIC = "BSC19-051" // 3式絶対零度砲（白マジック・相手スピリット1体を手札に戻す）
const YELLOW_ACCEL = "BS40-046" // 天使ビビビエル（黄・【アクセル】BP-3000）
const RED_ACCEL = "BS37-010" // 庚獣ゴールデン・アクセル・タイガー（赤・【アクセル】破壊）
const RED_MAGIC = "BS03-120" // フレイムサイクロン（赤マジック・BP5000以下を破壊）
const PURPLE_MAGIC = "BS01-129" // ポイズンシュート（紫マジック・コア1個をリザーブへ）
const KAGEMUSHA = "BS32-031" // 機巧武者S23（白・コスト3・【影武者】）
const FREE_NEXUS = "BS32-066" // 天守ドッグ（白ネクサス・【影武者】無償化）
const BURST_CARD = "SD06-016" // 絶甲氷盾（白マジック・バースト：自分のライフ減少後）
const BURST_IMMUNE = "BS39-RV006" // 蛇皇神帝アスクレピオーズ（《封印中》相手によって破棄されない）
const NEXUS_A = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const NEXUS_B = "BS01-099" // 百識の谷（赤ネクサス）
const NEXUS_C = "BS01-100" // ルビーの太陽（赤ネクサス）
const DRAW_NEXUS = "BS31-092" // 機巧城（『相手のエンドステップ』ライフが減っていなければ2枚ドロー）
const RV028 = "BS43-RV028" // 合成恐竜ディノゾール（青・コスト3・代わり支払い）
const RVX01 = "BS43-RVX01" // 凶龍爆神ガンディノス（赤・コスト7・【超強襲】）
const P055 = "P055" // プリふじさん（青・コスト3・【強襲】代わり支払い）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C003).name === "口寄せ恐龍 須帝羅號" && getCard(C003).cost === 8, "003は口寄せ恐龍 須帝羅號")
    assert(getCard(C011).name === "機巧忍者ウラカゲ" && getCard(C011).colors[0] === "white", "011は機巧忍者ウラカゲ")
    assert(getCard(C012).name === "サトリモンキ" && getCard(C012).levels.length === 3, "012はサトリモンキ（Lv3まで）")
    assert(getCard(X03).name === "源氏将軍ムリョウ" && getCard(X03).cost === 8, "X03は源氏将軍ムリョウ")
    assert(getCard(VANILLA).family.includes("地竜"), "VANILLAは地竜")
    assert(getCard(NINPU).family.includes("忍風"), "NINPUは忍風")
    assert(getCard(WHITE5).colors[0] === "white" && getCard(WHITE5).cost === 5, "WHITE5は白コスト5")
    assert(getCard(WHITE4).colors[0] === "white" && getCard(WHITE4).cost === 4, "WHITE4は白コスト4")
    assert(getCard(RED5).colors[0] === "red" && getCard(RED5).cost === 5, "RED5は赤コスト5")
    assert(getCard(WHITE_MAGIC).type === "magic" && getCard(WHITE_MAGIC).colors[0] === "white", "WHITE_MAGICは白マジック")
    assert(getCard(YELLOW_ACCEL).colors[0] === "yellow", "YELLOW_ACCELは黄")
    assert(getCard(RED_ACCEL).colors[0] === "red", "RED_ACCELは赤")
    assert(getCard(PURPLE_MAGIC).colors[0] === "purple", "PURPLE_MAGICは紫")
    assert(getCard(KAGEMUSHA).name === "機巧武者S23", "KAGEMUSHAは機巧武者S23")
    assert(getCard(FREE_NEXUS).name === "天守ドッグ" && getCard(FREE_NEXUS).type === "nexus", "FREE_NEXUSは天守ドッグ")
    assert(getCard(BURST_CARD).name === "絶甲氷盾", "BURST_CARDは絶甲氷盾")
    assert(getCard(BURST_IMMUNE).name === "蛇皇神帝アスクレピオーズ", "BURST_IMMUNEは蛇皇神帝アスクレピオーズ")
    assert(getCard(RV028).name === "合成恐竜ディノゾール", "RV028は合成恐竜ディノゾール")
    assert(getCard(RVX01).name === "凶龍爆神ガンディノス", "RVX01は凶龍爆神ガンディノス")
    assert(getCard(P055).name === "プリふじさん", "P055はプリふじさん")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}（失敗: ${err}）`)
}

function answer(s: GameState, pid: PlayerId, choice: Record<string, unknown>): void {
    ok(handleAction(s, pid, { type: "resolveChoice", ...choice } as Parameters<typeof handleAction>[2]), `選択に答える(${JSON.stringify(choice)})`)
}

function alive(s: GameState, pid: PlayerId, instanceId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((x) => x.instanceId === instanceId)
}

console.log("=== 1. BSC30-003-e1 召喚時：BP15000以下の相手スピリット/アルティメット1体を破壊 ===")
{
    const s = game("003-summon")
    s.phase = "main"
    const small = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", C003, 3) // Lv2 BP16000（対象外）
    s.players.p1.hand = [C003]
    ok(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }), "003をLv1で召喚")
    assert(!alive(s, "p2", small.instanceId), "003-e1: BP15000以下の相手スピリットを破壊")
    assert(alive(s, "p2", big.instanceId), "003-e1: BP16000は破壊しない")

    // Lv2召喚でも発火し、対象がいなければ何も起きない
    const s2 = game("003-summon2")
    s2.phase = "main"
    const big2 = put(s2, "p2", C003, 3)
    s2.players.p1.hand = [C003]
    ok(act(s2, "p1", { type: "summon", handIndex: 0, cores: 3 }), "003をLv2で召喚")
    assert(alive(s2, "p2", big2.instanceId), "003-e1: 対象がいなければ不発で進む")
}

console.log("=== 2. BSC30-003-e2 アタック中：白マジックを忍風/地竜の疲労で無効化（対話で払う1体を選ぶ） ===")
{
    const s = game("003-negate", true)
    s.phase = "attack"
    const attacker = put(s, "p1", C003, 3) // Lv2
    attacker.isRested = true // アタックで疲労している
    const ninpu = put(s, "p1", NINPU, 1)
    const chiru = put(s, "p1", VANILLA, 1) // 地竜
    const victim = put(s, "p1", WHITE5, 2)
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s, "p2", WHITE_MAGIC, "flash")
    assert(s.pendingChoice !== null, "003-e2: 無効化の確認が出る")
    assert(s.pendingChoice?.pid === "p1", "003-e2: 選ぶのは003の持ち主")
    const options = s.pendingChoice?.options ?? []
    assert(options.length === 2, `003-e2: 疲労させる候補ごとに選択肢（実際:${options.join("/")})`)
    // 2番目（地竜）を選ぶ
    answer(s, "p1", { option: options[1] })
    assert(alive(s, "p1", victim.instanceId), "003-e2: 白マジックが無効になり手札に戻らない")
    assert(chiru.isRested && !ninpu.isRested, "003-e2: 選んだ地竜だけが疲労する")

    // 断ればマジックが通る
    const s2 = game("003-negate-decline", true)
    s2.phase = "attack"
    const atk2 = put(s2, "p1", C003, 3)
    put(s2, "p1", NINPU, 1)
    const victim2 = put(s2, "p1", WHITE5, 2)
    s2.battle = { attackerInstanceId: atk2.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s2, "p2", WHITE_MAGIC, "flash")
    assert(s2.pendingChoice !== null, "003-e2: 断る場面でも確認が出る")
    answer(s2, "p1", {})
    if (s2.pendingChoice) answer(s2, s2.pendingChoice.pid, { instanceId: victim2.instanceId })
    assert(!alive(s2, "p1", victim2.instanceId), "003-e2: 断ればマジックが通る")
}

console.log("=== 3. BSC30-003-e2 黄アクセルは無効化・赤は無効化できない（Q12116） ===")
{
    const s = game("003-accel-yellow")
    s.phase = "attack"
    const attacker = put(s, "p1", C003, 3)
    attacker.isRested = true
    const ninpu = put(s, "p1", NINPU, 1)
    const victim = put(s, "p1", VANILLA, 1) // BP1000。黄アクセルBP-3000で破壊されるはず
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p2"
    s.players.p2.hand = [YELLOW_ACCEL]
    ok(act(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS40-046-e1" }), "相手が黄アクセルを使用")
    assert(alive(s, "p1", victim.instanceId), "003-e2: 黄アクセルが無効になる")
    assert(ninpu.isRested, "003-e2: 忍風が疲労して払う（非対話は先頭候補）")
    assert(s.players.p2.trashCards.includes(YELLOW_ACCEL), "003-e2: 無効化されたアクセルはトラッシュへ（Q6617）")

    const s2 = game("003-accel-red")
    s2.phase = "attack"
    const atk2 = put(s2, "p1", C003, 3)
    atk2.isRested = true
    const ninpu2 = put(s2, "p1", C003, 3) // 忍風/地竜だがBP16000で破壊対象外の払い手
    const victim2 = put(s2, "p1", VANILLA, 1)
    s2.battle = { attackerInstanceId: atk2.instanceId, blockerInstanceId: null, directed: false }
    s2.isFlashTiming = true
    s2.priorityPlayer = "p2"
    s2.players.p2.hand = [RED_ACCEL]
    ok(act(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-010-e1" }), "相手が赤アクセルを使用")
    assert(!alive(s2, "p1", victim2.instanceId), "003-e2: 赤アクセルは無効化できず通る（Q12116）")
    assert(!ninpu2.isRested, "003-e2: 赤では疲労コストも払わない")

    const s3 = game("003-magic-red")
    s3.phase = "attack"
    const atk3 = put(s3, "p1", C003, 3)
    atk3.isRested = true
    put(s3, "p1", C003, 3) // BP16000の払い手
    const victim3 = put(s3, "p1", VANILLA, 1)
    s3.battle = { attackerInstanceId: atk3.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s3, "p2", RED_MAGIC, "flash")
    assert(!alive(s3, "p1", victim3.instanceId), "003-e2: 赤マジックは無効化できない（Q12116）")
}

console.log("=== 4. BSC30-003-e2 動かない場面：Lv1／アタックしていない／払える味方がいない ===")
{
    // Lv1でアタック中
    const s = game("003-lv1", true)
    s.phase = "attack"
    const atk = put(s, "p1", C003, 1)
    put(s, "p1", NINPU, 1)
    const victim = put(s, "p1", WHITE5, 2)
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s, "p2", WHITE_MAGIC, "flash")
    if (s.pendingChoice) answer(s, s.pendingChoice.pid, { instanceId: victim.instanceId })
    assert(!alive(s, "p1", victim.instanceId), "003-e2: Lv1では無効化しない")

    // Lv2だが別のスピリットがアタック中
    const s2 = game("003-not-attacking", true)
    s2.phase = "attack"
    put(s2, "p1", C003, 3)
    const other = put(s2, "p1", NINPU, 1)
    const victim2 = put(s2, "p1", WHITE5, 2)
    s2.battle = { attackerInstanceId: other.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s2, "p2", WHITE_MAGIC, "flash")
    if (s2.pendingChoice) answer(s2, s2.pendingChoice.pid, { instanceId: victim2.instanceId })
    assert(!alive(s2, "p1", victim2.instanceId), "003-e2: 自分がアタックしていない間は無効化しない")

    // 忍風/地竜が疲労済みだけ（003自身も忍風/地竜だがアタックで疲労している想定で疲労状態にする）
    const s3 = game("003-no-payer", true)
    s3.phase = "attack"
    const atk3 = put(s3, "p1", C003, 3)
    atk3.isRested = true
    const ninpu3 = put(s3, "p1", NINPU, 1)
    ninpu3.isRested = true
    const victim3 = put(s3, "p1", WHITE5, 2)
    s3.battle = { attackerInstanceId: atk3.instanceId, blockerInstanceId: null, directed: false }
    resolveMagic(s3, "p2", WHITE_MAGIC, "flash")
    assert(s3.pendingChoice?.magicNegate === undefined, "003-e2: 払える味方がいなければ無効化の確認は出ない")
    if (s3.pendingChoice) answer(s3, s3.pendingChoice.pid, { instanceId: victim3.instanceId })
    assert(!alive(s3, "p1", victim3.instanceId), "003-e2: 払えなければマジックが通る")
}

console.log("=== 5. BSC30-011-e1 【真・影武者】：ソウルコアなしでも対象になれる（Q12128） ===")
{
    const s = game("011-shin", true)
    const target = put(s, "p1", VANILLA, 1) // ソウルコアなし
    s.players.p1.hand = [C011]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, target.instanceId, ["red"], "magic")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kagemusha !== undefined, "011-e1: 【真・影武者】の確認が出る")
    const opt = s.pendingChoice!.options!.find((o) => o.includes("真・影武者"))!
    assert(opt !== undefined, "011-e1: 選択肢は【真・影武者】と出る")
    answer(s, "p1", { option: opt })
    if (s.pendingChoice?.effectCostPay) answer(s, "p1", { option: s.pendingChoice.options![0] })
    assert(s.pendingChoice === null, "011-e1: 選択待ちが残らない")
    assert(alive(s, "p1", target.instanceId), "011-e1: 元のスピリットは破壊されない")
    assert(s.players.p1.trashCards.includes(C011), "011-e1: 対象が011のみになり、赤の破壊を受ける")

    // 断れば元の対象が破壊される
    const s2 = game("011-shin-decline", true)
    const target2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [C011]
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, target2.instanceId, ["red"], "magic")
    assert(s2.pendingChoice?.kagemusha !== undefined, "011-e1: 断る場面でも確認が出る")
    answer(s2, "p1", {})
    assert(!alive(s2, "p1", target2.instanceId), "011-e1: 断れば元の対象が破壊される")
    assert(s2.players.p1.hand.includes(C011), "011-e1: 011は手札に残る")
}

console.log("=== 6. BSC30-011-e1+e2 紫のコア除去の身代わりになり、重装甲で受けない（Q12130） ===")
{
    const s = game("011-purple", true)
    const target = put(s, "p1", VANILLA, 2)
    s.players.p1.hand = [C011]
    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], side: "any", count: 1 }, target.instanceId, ["purple"], "magic")
    assert(s.pendingChoice?.kagemusha !== undefined, "011-e1: 紫のコア除去でも確認が出る")
    const opt = s.pendingChoice!.options!.find((o) => o.includes("ウラカゲ"))!
    answer(s, "p1", { option: opt })
    if (s.pendingChoice?.effectCostPay) answer(s, "p1", { option: s.pendingChoice.options![0] })
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === C011)
    assert(summoned !== undefined, "011-e1: 011が召喚されて場に残る")
    assert(target.cores === 2, "011-e1: 元のスピリットのコアは減らない")
    assert(summoned!.cores >= 1, "011-e2: 重装甲（紫）でコア除去を受けない（Q12130）")
}

console.log("=== 7. BSC30-011-e2 重装甲：紫/黄/青を受けず、赤は受ける ===")
{
    for (const color of ["purple", "yellow", "blue"] as const) {
        const s = game(`011-armor-${color}`)
        const inst = put(s, "p1", C011, 1)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, inst.instanceId, [color], "magic")
        assert(alive(s, "p1", inst.instanceId), `011-e2: ${color}の効果を受けない`)
    }
    const s = game("011-armor-red")
    const inst = put(s, "p1", C011, 2) // Lv2でも同じ
    assert(spiritHasKeyword(s, "p1", inst, "shinKagemusha"), "011-e1: 【真・影武者】を持つ")
    assert(!spiritHasKeyword(s, "p1", inst, "kagemusha"), "011-e1: 【影武者】としては扱わない（Q12128）")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, inst.instanceId, ["red"], "magic")
    assert(!alive(s, "p1", inst.instanceId), "011-e2: 赤の効果は受ける")
}

console.log("=== 8. BSC30-011-e1 天守ドッグの無償化は【真・影武者】に効かない ===")
{
    const s = game("011-no-free", true)
    put(s, "p1", FREE_NEXUS, 0)
    const target = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C011]
    s.players.p1.reserve = 0 // コストを払えない。無償化が効けば提示されるはず
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, target.instanceId, ["red"], "magic")
    assert(s.pendingChoice === null, "011-e1: 無償化が効かないので提示されない")
    assert(!alive(s, "p1", target.instanceId), "011-e1: 元の対象が破壊される")

    // 対照：通常の【影武者】は天守ドッグで無償提示される
    const s2 = game("011-free-control", true)
    enableSoulCore(s2)
    put(s2, "p1", FREE_NEXUS, 0)
    const target2 = put(s2, "p1", VANILLA, 1)
    target2.soulCoreOn = true
    s2.players.p1.soulCore = { zone: "instance", instanceId: target2.instanceId }
    s2.players.p1.hand = [KAGEMUSHA]
    s2.players.p1.reserve = 0
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, target2.instanceId, ["red"], "magic")
    assert(s2.pendingChoice?.kagemusha !== undefined, "対照: 【影武者】は天守ドッグで無償提示される")
}

console.log("=== 9. BSC30-012-e1 相手バースト表向き（Q12131〜Q12134） ===")
{
    const s = game("012-faceup")
    placeBurst(s, "p2", BURST_CARD)
    placeBurst(s, "p1", BURST_CARD)
    // 012がいない間は伏せたまま
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.burst === null, "012-e1: 012がいなければ相手バーストは見えない")
    const monkey = put(s, "p1", C012, 1) // Lv1
    const v1 = viewFor(s, { kind: "player", pid: "p1" })
    assert(v1.players.p2.burst === BURST_CARD && v1.players.p2.burstRevealed, "012-e1: 相手バーストが表向きで見える")
    const v2 = viewFor(s, { kind: "player", pid: "p2" })
    assert(v2.players.p2.burst === BURST_CARD && v2.players.p2.burstRevealed, "012-e1: 持ち主側でも表向きと分かる")
    assert(v2.players.p1.burst === null && !v2.players.p1.burstRevealed, "012-e1: 012持ち主のバーストは相手に見えない")
    // セットされたバーストのまま（Q12132）：場のマジックにはならない（Q12134）
    assert(s.players.p2.burst === BURST_CARD && s.players.p2.burstSet, "012-e1: セットされたバーストのまま（Q12132）")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.field.spirits.length === 0, "012-e1: フィールドのカードにはならない（Q12134）")
    // 場を離れれば裏向きに戻る（Q12131）
    destroySpirit(s, "p1", monkey.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(viewFor(s, { kind: "player", pid: "p1" }).players.p2.burst === null, "012-e1: 012が離れれば裏向きに戻る（Q12131）")

    // 後からセットした相手バーストも表向き。Lv3でも同じ
    const s2 = game("012-faceup-late")
    put(s2, "p1", C012, 3) // Lv3
    placeBurst(s2, "p2", BURST_CARD)
    assert(viewFor(s2, { kind: "player", pid: "p1" }).players.p2.burst === BURST_CARD, "012-e1: 後からセットしても表向き（Lv3）")

    // 両者が012を持つと互いのバーストが表向き
    const s3 = game("012-faceup-both")
    put(s3, "p1", C012, 1)
    put(s3, "p2", C012, 1)
    placeBurst(s3, "p1", BURST_CARD)
    placeBurst(s3, "p2", BURST_CARD)
    assert(viewFor(s3, { kind: "player", pid: "p1" }).players.p2.burst === BURST_CARD, "012-e1: 両者012で相手バースト表向き")
    assert(viewFor(s3, { kind: "player", pid: "p2" }).players.p1.burst === BURST_CARD, "012-e1: 両者012で逆側も表向き")
}

console.log("=== 10. BSC30-012-e2 Lv3 相手による破壊時：相手バーストを破棄して疲労で残る ===")
{
    const s = game("012-revive", true)
    const monkey = put(s, "p1", C012, 3) // Lv3
    placeBurst(s, "p2", BURST_CARD)
    destroySpirit(s, "p1", monkey.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice !== null, "012-e2: 残るかどうかの確認が出る")
    answer(s, "p1", { option: s.pendingChoice!.options![0] })
    assert(alive(s, "p1", monkey.instanceId), "012-e2: フィールドに残る")
    assert(monkey.isRested, "012-e2: 疲労状態で残る")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_CARD), "012-e2: 相手バーストが破棄される")

    // 断れば破壊され、相手バーストは残る
    const s2 = game("012-revive-decline", true)
    const monkey2 = put(s2, "p1", C012, 3)
    placeBurst(s2, "p2", BURST_CARD)
    destroySpirit(s2, "p1", monkey2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice !== null, "012-e2: 断る場面でも確認が出る")
    answer(s2, "p1", {})
    assert(!alive(s2, "p1", monkey2.instanceId), "012-e2: 断れば破壊される")
    assert(s2.players.p2.burst === BURST_CARD, "012-e2: 断れば相手バーストは残る")
}

console.log("=== 11. BSC30-012-e2 動かない場面：Lv2／相手バーストなし／自分の効果／破棄できないバースト ===")
{
    const s = game("012-revive-lv2")
    const monkey = put(s, "p1", C012, 2) // Lv2
    placeBurst(s, "p2", BURST_CARD)
    destroySpirit(s, "p1", monkey.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!alive(s, "p1", monkey.instanceId), "012-e2: Lv2では残らない")
    assert(s.players.p2.burst === BURST_CARD, "012-e2: Lv2では相手バーストも破棄されない")

    const s2 = game("012-revive-noburst")
    const monkey2 = put(s2, "p1", C012, 3)
    destroySpirit(s2, "p1", monkey2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!alive(s2, "p1", monkey2.instanceId), "012-e2: 相手バーストがなければ残らない")

    const s3 = game("012-revive-own")
    const monkey3 = put(s3, "p1", C012, 3)
    placeBurst(s3, "p2", BURST_CARD)
    destroySpirit(s3, "p1", monkey3.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(!alive(s3, "p1", monkey3.instanceId), "012-e2: 自分の効果による破壊では残らない")
    assert(s3.players.p2.burst === BURST_CARD, "012-e2: 自分の効果では相手バーストも破棄されない")

    const s4 = game("012-revive-immune")
    enableSoulCore(s4)
    s4.players.p2.soulCore = { zone: "life" } // 《封印中》の条件
    const monkey4 = put(s4, "p1", C012, 3)
    placeBurst(s4, "p2", BURST_IMMUNE)
    destroySpirit(s4, "p1", monkey4.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!alive(s4, "p1", monkey4.instanceId), "012-e2: 破棄されないバーストでは払えず残らない")
    assert(s4.players.p2.burst === BURST_IMMUNE, "012-e2: 破棄されないバーストはセットのまま")
}

console.log("=== 12. BSC30-X03-e1+e3 フラッシュ《煌臨：白＆コスト5以上》＋煌臨時2体手札戻し ===")
{
    const s = game("x03-flash")
    enableSoulCore(s)
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const host = put(s, "p1", WHITE5, 2)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [X03]
    ok(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "X03-e1: 白コスト5に煌臨")
    assert(host.cardId === X03, "X03-e1: 煌臨して重なる")
    assert(s.players.p1.soulCore?.zone === "trash", "X03-e1: [ソウルコア]はトラッシュへ")
    assert(!alive(s, "p2", opp1.instanceId) && !alive(s, "p2", opp2.instanceId), "X03-e3: 相手スピリット2体を手札に戻す")
    assert(s.players.p2.hand.filter((id) => id === VANILLA).length === 2, "X03-e3: 戻った2枚が相手手札にある")

    // 条件外（白コスト4／赤コスト5）には煌臨できない
    const s2 = game("x03-flash-cond")
    enableSoulCore(s2)
    s2.phase = "attack"
    s2.isFlashTiming = true
    s2.priorityPlayer = "p1"
    const host2 = put(s2, "p1", WHITE4, 1)
    const host3 = put(s2, "p1", RED5, 1)
    s2.players.p1.hand = [X03]
    assert(act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "X03-e1: 白コスト4には煌臨できない")
    assert(act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) !== null, "X03-e1: 赤コスト5には煌臨できない")
}

console.log("=== 13. BSC30-X03-e2 『相手のエンドステップ』手札から煌臨（対話で重ね先を選ぶ） ===")
{
    const s = game("x03-endstep", true)
    enableSoulCore(s)
    s.turnPlayer = "p2"
    s.phase = "end"
    const hostA = put(s, "p1", WHITE5, 2)
    const hostB = put(s, "p1", WHITE5, 2)
    const opp1 = put(s, "p2", VANILLA, 1)
    put(s, "p2", NEXUS_A, 0)
    s.players.p1.hand = [X03]
    fireStepTriggers(s, "end", undefined, "enter")
    assert(s.pendingChoice !== null, "X03-e2: 相手エンドステップで確認が出る")
    assert(s.pendingChoice?.pid === "p1", "X03-e2: 選ぶのはX03の持ち主")
    const options = s.pendingChoice!.options ?? []
    const pickB = options.findIndex((o) => o.includes("2"))
    answer(s, "p1", { option: options[pickB >= 0 ? pickB : options.length - 1] })
    assert(hostB.cardId === X03 || hostA.cardId === X03, "X03-e2: 選んだスピリットに重なる")
    assert(s.players.p1.soulCore?.zone === "trash", "X03-e2: [ソウルコア]は通常どおりトラッシュへ")
    assert(!alive(s, "p2", opp1.instanceId), "X03-e3: 煌臨時効果で相手スピリットが戻る")
    assert(alive(s, "p2", s.players.p2.field.nexuses[0]!.instanceId), "X03-e4: 重ねた同じエンドステップではネクサスを戻さない（Q12158）")
}

console.log("=== 14. BSC30-X03-e2 動かない場面：条件外／ソウルコアがトラッシュ／自分のエンドステップ ===")
{
    for (const [seed, hostCard] of [["x03-end-white4", WHITE4], ["x03-end-red5", RED5]] as const) {
        const s = game(seed, true)
        enableSoulCore(s)
        s.turnPlayer = "p2"
        s.phase = "end"
        put(s, "p1", hostCard, 1)
        s.players.p1.hand = [X03]
        fireStepTriggers(s, "end", undefined, "enter")
        assert(s.pendingChoice === null, `X03-e2: ${hostCard}だけでは煌臨条件を満たさず聞かれない（Q12157）`)
        assert(s.players.p1.hand.includes(X03), "X03-e2: 手札に残る")
    }

    const s = game("x03-end-soultrash", true)
    enableSoulCore(s, { zone: "trash" })
    s.turnPlayer = "p2"
    s.phase = "end"
    put(s, "p1", WHITE5, 2)
    s.players.p1.hand = [X03]
    fireStepTriggers(s, "end", undefined, "enter")
    assert(s.pendingChoice === null, "X03-e2: [ソウルコア]がトラッシュでは聞かれない")

    const s2 = game("x03-own-end", true)
    enableSoulCore(s2)
    s2.turnPlayer = "p1"
    s2.phase = "end"
    put(s2, "p1", WHITE5, 2)
    s2.players.p1.hand = [X03]
    fireStepTriggers(s2, "end", undefined, "enter")
    assert(s2.pendingChoice === null, "X03-e2: 自分のエンドステップでは聞かれない")
}

console.log("=== 15. BSC30-X03-e2 そのエンドステップで引いた分は使えない（Q12160） ===")
{
    const s = game("x03-drawn", true)
    enableSoulCore(s)
    s.turnPlayer = "p2"
    s.phase = "end"
    put(s, "p1", WHITE5, 2)
    put(s, "p1", DRAW_NEXUS, 0) // 『相手のエンドステップ』ライフが減っていなければ2枚ドロー
    s.players.p1.deck = [X03, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = []
    fireStepTriggers(s, "end", undefined, "enter")
    assert(s.players.p1.hand.includes(X03), "X03-e2: エンドステップでX03を引いた")
    assert(s.pendingChoice === null, "X03-e2: 引いたばかりのX03は使えない（Q12160）")
    assert(s.players.p1.field.spirits[0]!.cardId === WHITE5, "X03-e2: 重なっていない")
}

console.log("=== 16. BSC30-X03-e4 相手エンドステップ：ネクサスすべてを好きな順番でデッキの上へ（F30-15） ===")
{
    const s = game("x03-nexus-order", true)
    s.turnPlayer = "p2"
    s.phase = "end"
    put(s, "p1", X03, 1) // Lv1
    const nA = put(s, "p2", NEXUS_A, 0)
    const nB = put(s, "p2", NEXUS_B, 0)
    const nC = put(s, "p2", NEXUS_C, 0)
    fireStepTriggers(s, "end", undefined, "enter")
    assert(s.pendingChoice?.orderPick !== undefined, "X03-e4: 戻す順番を聞く")
    // A→B→C の順に戻す（後から戻したものが上になるので、デッキの上から C・B・A）
    answer(s, "p1", { order: [nA.instanceId, nB.instanceId, nC.instanceId] })
    assert(s.players.p2.field.nexuses.length === 0, "X03-e4: 相手ネクサスすべてが戻る")
    assert(
        s.players.p2.deck[0] === NEXUS_C && s.players.p2.deck[1] === NEXUS_B && s.players.p2.deck[2] === NEXUS_A,
        `X03-e4: 選んだ順番どおりデッキの上に積まれる（実際:${s.players.p2.deck.slice(0, 3).join(",")})`,
    )

    // 1つだけなら順番は聞かない。Lv2でも発火する
    const s2 = game("x03-nexus-one", true)
    s2.turnPlayer = "p2"
    s2.phase = "end"
    put(s2, "p1", X03, 2) // Lv2
    put(s2, "p2", NEXUS_A, 0)
    fireStepTriggers(s2, "end", undefined, "enter")
    assert(s2.pendingChoice === null, "X03-e4: ネクサス1つでは順番を聞かない")
    assert(s2.players.p2.field.nexuses.length === 0 && s2.players.p2.deck[0] === NEXUS_A, "X03-e4: 1つでもデッキの上へ戻る（Lv2）")
}

console.log("=== 17. BSC30-X03-e4 動かない場面：ライフが減ったターン／戻せないネクサスは残る ===")
{
    const s = game("x03-nexus-lifelost", true)
    s.turnPlayer = "p2"
    s.phase = "end"
    put(s, "p1", X03, 1)
    put(s, "p2", NEXUS_A, 0)
    // このターン自分のライフが減って、戻ってきた状態（Q12159：減った事実で判定）
    s.lifeLostThisTurn = { p1: true }
    fireStepTriggers(s, "end", undefined, "enter")
    assert(s.players.p2.field.nexuses.length === 1, "X03-e4: ライフが減ったターンは戻さない（Q12159）")

    // 青ネクサスをデッキに戻せなくする相手スピリットがいる場合、そのネクサスだけ残る
    const s2 = game("x03-nexus-protected", true)
    s2.turnPlayer = "p2"
    s2.phase = "end"
    put(s2, "p1", X03, 1)
    put(s2, "p2", "BS42-065", 1) // 龍皇海賊団 操舵のビッグマウス（青ネクサスはデッキに戻らない）
    const blueNexus = put(s2, "p2", "BS03-113", 0) // 力奪う凱旋門（青ネクサス）
    const redNexus = put(s2, "p2", NEXUS_A, 0)
    fireStepTriggers(s2, "end", undefined, "enter")
    if (s2.pendingChoice?.orderPick) {
        answer(s2, "p1", { order: [...s2.pendingChoice.orderPick.keys] })
    }
    assert(alive(s2, "p2", blueNexus.instanceId), "X03-e4: 戻せないネクサスはフィールドに残る")
    assert(!alive(s2, "p2", redNexus.instanceId), "X03-e4: 戻せるネクサスは戻る")
}

function attackUnblocked(s: GameState, attackerId: string): void {
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
    if (s.battle && !s.pendingChoice && !s.isFlashTiming) {
        handleAction(s, "p2", { type: "takeLife" })
    }
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 18. BS43-RV028 代わり支払いが【超強襲】でも使える（Q7115） ===")
{
    const s = game("rv028-chokyoshu")
    const rvx = put(s, "p1", RVX01, 1)
    const rv028 = put(s, "p1", RV028, 1)
    // ネクサスなし。代わり支払いだけが払える
    const lifeBefore = s.players.p2.life
    attackUnblocked(s, rvx.instanceId)
    assert(rv028.isRested, "RV028: 【超強襲】の代わりに疲労する")
    assert(!rvx.isRested, "RVX01-e2: 回復する")
    assert(s.players.p2.life === lifeBefore - 2, "RVX01-e2: アタックで1＋効果で相手ライフのコア1個がリザーブへ")

    // RV028が疲労済みなら代わり支払いはできない
    const s2 = game("rv028-rested")
    const rvx2 = put(s2, "p1", RVX01, 1)
    const rv028b = put(s2, "p1", RV028, 1)
    rv028b.isRested = true
    attackUnblocked(s2, rvx2.instanceId)
    assert(rvx2.isRested, "RV028: 疲労済みでは代わり支払いできず回復しない")

    // P055（【強襲】のみ）は【超強襲】の代わりにならない
    const s3 = game("p055-chokyoshu")
    const rvx3 = put(s3, "p1", RVX01, 1)
    const p055 = put(s3, "p1", P055, 1)
    attackUnblocked(s3, rvx3.instanceId)
    assert(!p055.isRested, "P055: 【超強襲】では疲労しない")
    assert(rvx3.isRested, "P055: 代わり支払いできず回復しない")
}

console.log("=== 19. BS43-RV028 対話：ネクサス疲労と代わり支払いを選べる ===")
{
    const s = game("rv028-choice", true)
    const rvx = put(s, "p1", RVX01, 1)
    const rv028 = put(s, "p1", RV028, 1)
    const nexus = put(s, "p1", NEXUS_A, 0)
    attackUnblocked(s, rvx.instanceId)
    // バトル終了時の発動確認→支払い方の選択、の順に答える
    for (let i = 0; i < 4 && s.pendingChoice; i++) {
        const options = s.pendingChoice.options ?? []
        const pick = options.find((o) => o.includes("ディノゾール")) ?? options[0]
        if (pick === undefined) break
        answer(s, s.pendingChoice.pid, { option: pick })
    }
    assert(rv028.isRested, "RV028: 対話で代わり支払いを選べる")
    assert(!nexus.isRested, "RV028: ネクサスは疲労しない")
    assert(!rvx.isRested, "RVX01-e2: 回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1953）")
