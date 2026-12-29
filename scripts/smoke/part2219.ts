// smoke パート2219（BS48-X10 創界神アプロディーテ：FW1-16 マジック使用《神託》／FW1-17 持ち主自身へのアタック。docs/design/ATTACK_SIDES.md 段2・Q22976〜Q22984）
import { decideAiAction } from "../../server/src/ai"
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const APHRODITE = "BS48-X10" // 創界神アプロディーテ（黄・創界神ネクサス・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・Lv1 BP2000）
const GAKUZOKU_SPIRIT = "BS48-049" // 神華の妖精アザレア（黄・スピリット・コスト3・天渡/楽族）
const GAKUZOKU_MAGIC = "BS48-093" // クローバーフィールド（黄・マジック・コスト4・楽族）
const BUTTERFLY = "BS48-081" // 美神霊杖バタフライ・エフェクト（黄・神話ブレイヴ・楽族マジック再発揮）
const YELLOW_MAGIC = "BS02-108" // マジックブック（黄・マジック・コスト5・非楽族・フラッシュBP+4000）
const RED_MAGIC = "BS01-118" // コールオブロスト（赤・マジック・コスト4・フラッシュBP+2000）
const ACCEL_SPIRIT = "BS37-012" // メイン【アクセル：コスト4(2)】スピリット
const MIRROR_HALL = "BS02-083" // 鏡の回廊（白・ネクサス・Lv2 相手マジック無効）
const ON_ATTACK_SPIRIT = "BS48-056" // 神華の妖精女王マリーゴールド（黄・スピリット・Lv2 BP8000・アタック時デッキ下1ドロー）
const ATTACK_AFTER_BURST = "BS15-080" // 【バースト：相手のスピリットのアタック後】
const MIBLOCK = "BS47-CP04" // 魁の覇王ミブロック・ブレイヴァー（相手アタックステップ終了時、相手アタックなしでライフ-1）
const PLAIN_BRAVE = "BS32-059" // 亀甲獣カブトガメ（効果の無いブレイヴ）
const GRAN_RORO = "BS44-CP01" // 世界幼竜グラン・ロロ・ドラゴン（Lv2アタック時【界放：1】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(APHRODITE).name === "創界神アプロディーテ" && getCard(APHRODITE).type === "nexus", "BS48-X10は創界神アプロディーテ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
    assert(getCard(GAKUZOKU_SPIRIT).type === "spirit" && getCard(GAKUZOKU_SPIRIT).cost === 3, "GAKUZOKU_SPIRITはコスト3楽族スピリット")
    assert(getCard(GAKUZOKU_MAGIC).type === "magic" && getCard(GAKUZOKU_MAGIC).colors.includes("yellow"), "GAKUZOKU_MAGICは黄の楽族マジック")
    assert(getCard(YELLOW_MAGIC).type === "magic" && getCard(YELLOW_MAGIC).cost === 5 && getCard(YELLOW_MAGIC).colors.includes("yellow"), "YELLOW_MAGICはコスト5黄マジック")
    assert(getCard(RED_MAGIC).type === "magic" && getCard(RED_MAGIC).cost === 4 && getCard(RED_MAGIC).colors.includes("red"), "RED_MAGICはコスト4赤マジック")
    assert(getCard(ACCEL_SPIRIT).type === "spirit", "ACCEL_SPIRITはスピリット")
    assert(getCard(MIRROR_HALL).name === "鏡の回廊" && getCard(MIRROR_HALL).type === "nexus", "MIRROR_HALLは鏡の回廊")
    assert(getCard(ON_ATTACK_SPIRIT).type === "spirit", "ON_ATTACK_SPIRITはアタック時効果持ちスピリット")
    assert(getCard(MIBLOCK).name === "魁の覇王ミブロック・ブレイヴァー", "MIBLOCKはBS47-CP04")
    assert(getCard(GRAN_RORO).name === "世界幼竜グラン・ロロ・ドラゴン", "GRAN_ROROはBS44-CP01")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && !s.winner && !s.pendingChoice && guard++ < 20) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `closeFlash pass失敗: ${err}`)
    }
    assert(!s.isFlashTiming || s.winner !== null || s.pendingChoice !== null, "closeFlash が収束しない")
}

console.log("=== 1. FW1-16: 配置時3枚破棄で楽族マジックも数える ===")
{
    const s = game("fw1-16-deploy")
    s.players.p1.hand = [APHRODITE]
    // デッキ上から 楽族マジック・楽族コスト3スピリット・バニラ（対象外）
    s.players.p1.deck = [GAKUZOKU_MAGIC, GAKUZOKU_SPIRIT, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err === null, `配置失敗: ${err}`)
    const gw = s.players.p1.field.grandwalkers[0]
    assert(gw !== undefined && gw.cores === 2, `配置時《神託》で楽族マジック+楽族スピリットの計2コア置かれるべき（実際: ${gw?.cores}）`)
}

console.log("=== 2. FW1-16: 楽族マジック使用でコア+1／再発揮(Q22976)では2個目を置かない ===")
{
    const s = game("fw1-16-magic-repeat")
    const gw = putGw(s, "p1", APHRODITE, 0)
    // フラッシュタイミングで楽族マジック（クローバーフィールド）を使用
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [GAKUZOKU_MAGIC]
    s.phase = "attack"
    s.battle = { attackerInstanceId: putSpirit(s, "p1", VANILLA, 1).instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp.instanceId })
    assert(err === null, `楽族マジック使用失敗: ${err}`)
    assert(gw.cores === 1, `楽族マジック使用でコア+1されるべき（実際: ${gw.cores}）`)

    // Q22976: バタフライ・エフェクトを合体した状態で楽族マジックを再発揮しても+1のみ（+2にならない）
    const s2 = game("fw1-16-q22976")
    const gw2 = putGw(s2, "p1", APHRODITE, 0)
    s2.players.p1.hand = [BUTTERFLY]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: gw2.instanceId }) === null, "バタフライ・エフェクトを合体召喚")
    assert((gw2.braveRefs?.length ?? 0) === 1, "バタフライ・エフェクトが創界神アプロディーテに合体している")
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [GAKUZOKU_MAGIC]
    s2.phase = "attack"
    s2.battle = { attackerInstanceId: putSpirit(s2, "p1", VANILLA, 1).instanceId, blockerInstanceId: null, directed: false }
    s2.isFlashTiming = true
    s2.priorityPlayer = "p1"
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp2.instanceId })
    assert(err2 === null, `バタフライ再発揮時の使用失敗: ${err2}`)
    assert(gw2.cores === 1, `Q22976: 再発揮しても《神託》は1個だけ（実際: ${gw2.cores}）`)
}

console.log("=== 3. FW1-16: 対象外マジック・アクセルは不可／無効化された楽族マジックは+1／askモード確認 ===")
{
    // 非楽族マジック・アクセルでは増えない
    const s = game("fw1-16-neg")
    const gw = putGw(s, "p1", APHRODITE, 0)
    s.players.p1.hand = [YELLOW_MAGIC, ACCEL_SPIRIT]
    const err1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err1 === null, `非楽族マジック使用失敗: ${err1}`)
    assert(gw.cores === 0, `非楽族マジックでは《神託》しない（実際: ${gw.cores}）`)
    const err2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-012-e1" })
    assert(err2 === null, `アクセル使用失敗: ${err2}`)
    assert(gw.cores === 0, `【アクセル】はマジック使用ではないため《神託》しない（実際: ${gw.cores}）`)

    // 無効化された楽族マジックでも《神託》する
    const sNeg = game("fw1-16-negated")
    const gwNeg = putGw(sNeg, "p1", APHRODITE, 0)
    putNexus(sNeg, "p2", MIRROR_HALL, 3) // Lv2: 相手マジック無効
    const opp = putSpirit(sNeg, "p2", VANILLA, 1)
    sNeg.players.p1.hand = [GAKUZOKU_MAGIC]
    sNeg.phase = "attack"
    sNeg.battle = { attackerInstanceId: putSpirit(sNeg, "p1", VANILLA, 1).instanceId, blockerInstanceId: null, directed: false }
    sNeg.isFlashTiming = true
    sNeg.priorityPlayer = "p1"
    const err3 = handleAction(sNeg, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp.instanceId })
    assert(err3 === null, `無効化時の楽族マジック使用失敗: ${err3}`)
    assert(gwNeg.cores === 1, `無効にされた楽族マジックでも《神託》でコア+1されるべき（実際: ${gwNeg.cores}）`)

    // oracleMode: "ask" で確認が出る（置く／置かない）
    const sAsk = game("fw1-16-ask", true)
    sAsk.players.p1.oracleMode = "ask"
    const gwAsk = putGw(sAsk, "p1", APHRODITE, 0)
    const oppAsk = putSpirit(sAsk, "p2", VANILLA, 1)
    sAsk.players.p1.hand = [GAKUZOKU_MAGIC]
    sAsk.phase = "attack"
    sAsk.battle = { attackerInstanceId: putSpirit(sAsk, "p1", VANILLA, 1).instanceId, blockerInstanceId: null, directed: false }
    sAsk.isFlashTiming = true
    sAsk.priorityPlayer = "p1"
    const err4 = handleAction(sAsk, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppAsk.instanceId })
    assert(err4 === null, `askモード使用失敗: ${err4}`)
    // まずクローバーフィールドのBP-5000対象選択が出たら答える
    let askGuard = 0
    while (sAsk.pendingChoice && !sAsk.pendingChoice.prompt.includes("《神託》") && askGuard++ < 10) {
        const c = sAsk.pendingChoice
        const act = c.kind === "option" && c.options !== undefined
            ? { type: "resolveChoice" as const, option: c.options[0]! }
            : { type: "resolveChoice" as const, instanceId: c.candidates[0]! }
        const e = handleAction(sAsk, c.pid, act)
        assert(e === null, `途中選択失敗: ${e}`)
    }
    assert(sAsk.pendingChoice?.prompt.includes("《神託》") === true, `askモードで《神託》の確認が出るべき（実際: ${sAsk.pendingChoice?.prompt}）`)
    const eDecline = handleAction(sAsk, "p1", { type: "resolveChoice" })
    assert(eDecline === null, `《神託》辞退失敗: ${eDecline}`)
    assert(gwAsk.cores === 0, `《神託》を断ったらコアは増えない（実際: ${gwAsk.cores}）`)
}

console.log("=== 4. X10-4（黄シンボル扱い）＆ X10-8（【神域】Lv2 手札の黄マジックコスト-1） ===")
{
    const s = game("x10-symbol-domain")
    const gw = putGw(s, "p1", APHRODITE, 0) // Lv1 (0コア)
    // Lv1でも黄シンボルとして軽減に効く：YELLOW_MAGIC（コスト5・黄軽減2）→ メインステップでは軽減1でコスト4
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC)) === 4, `Lv1黄シンボル軽減1でコスト4（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC))}）`)
    // アタックステップでもLv1なら【神域】は効かない（コスト4のまま）
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC)) === 4, `Lv1アタックステップは【神域】不発でコスト4（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC))}）`)
    // Lv2（コア5）にするとお互いのアタックステップで手札の黄マジックがさらに-1（コスト3）
    gw.cores = 5
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC)) === 3, `Lv2アタックステップは手札の黄マジックがコスト3（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC))}）`)
    // 相手のアタックステップでも効く
    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC)) === 3, `相手アタックステップでもコスト3（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC))}）`)
    // 赤マジック・手元の黄マジック・メインステップには効かない
    assert(effectiveCost(s, "p1", getCard(RED_MAGIC)) === 4, `赤マジックには効かない（実際: ${effectiveCost(s, "p1", getCard(RED_MAGIC))}）`)
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC), false, [], false, false, false, "tegamoto") === 4, `手元の黄マジックには効かない（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC), false, [], false, false, false, "tegamoto")}）`)
    s.phase = "main"
    assert(effectiveCost(s, "p1", getCard(YELLOW_MAGIC)) === 4, `メインステップでは効かない（実際: ${effectiveCost(s, "p1", getCard(YELLOW_MAGIC))}）`)
}

console.log("=== 5. FW1-17: 疲労相手が持ち主自身にアタック（フラッシュ開始・ブロックなし→デッキ下） ===")
{
    const s = game("fw1-17-unblocked")
    const gw = putGw(s, "p1", APHRODITE, 6)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, true) // 疲労状態
    const lifeBefore = s.players.p2.life
    const deckBefore = s.players.p2.deck.length
    const err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `アタックステップ移行失敗: ${err}`)
    assert(gw.cores === 0, `【神技：6】でコア6個をボイドへ（残り: ${gw.cores}）`)
    assert(s.battle !== null && s.battle.attackerInstanceId === oppSp.instanceId, "疲労した相手スピリットがアタック中であるべき")
    assert(s.battle?.attackerPid === "p2" && s.battle?.defenderPid === "p2", "attackerPid・defenderPid ともに持ち主(p2)")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", `Q22979: フラッシュは持ち主(p2)から始まるべき（実際: ${s.priorityPlayer}）`)
    closeFlash(s)
    const errLife = handleAction(s, "p2", { type: "takeLife" })
    assert(errLife === null, `ライフ受け失敗: ${errLife}`)
    assert(s.players.p2.life === lifeBefore - 1, "持ち主のライフが1減る")
    assert(s.battle === null, "バトルが終了している")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "アタックしたスピリットは場から離れる")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "バトル終了時に持ち主のデッキの下に戻る")
    assert(s.players.p2.trashCards.length === 0, "トラッシュには置かれない")
}

console.log("=== 5b. FW1-17: 合体しているスピリットが戻るとき、持ち主がブレイヴを残すかを選び、その後もステップが続く ===")
for (const keep of [true, false]) {
    const s = game(`fw1-17-brave-${keep}`)
    putGw(s, "p1", APHRODITE, 6)
    const host = putSpirit(s, "p2", ON_ATTACK_SPIRIT, 2, true)
    const br = createInstance(PLAIN_BRAVE, s.turn, 0)
    br.braveCombined = true
    s.players.p2.field.combinedBraves.push(br)
    host.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    const own = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    s.interactiveTargets = true
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "合体していたスピリットはデッキの下に戻る")
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p2", "ブレイヴを残すかを持ち主に聞く")
    if (pc !== null) assert(handleAction(s, "p2", keep ? { type: "resolveChoice", option: pc.options![0]! } : { type: "resolveChoice" }) === null, "残すかを答える")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === PLAIN_BRAVE) === keep, `ブレイヴが${keep ? "残る" : "残らない"}`)
    assert(s.pendingChoice === null && s.battle === null && s.phase === "attack" && s.turnPlayer === "p1", "使用者のアタックステップが続く")
    assert(handleAction(s, "p1", { type: "attack", instanceId: own.instanceId }) === null, "使用者は続けてアタックできる")
}

console.log("=== 6. FW1-17: 自分のスピリットでブロック（高BP撃破／同BP相打ち→どちらもトラッシュ） ===")
{
    // 6a: 高BPスピリットでブロックして撃破
    const s1 = game("fw1-17-block-win")
    putGw(s1, "p1", APHRODITE, 6)
    const attacker = putSpirit(s1, "p2", VANILLA, 1, true) // BP2000
    const blocker = putSpirit(s1, "p2", ON_ATTACK_SPIRIT, 2, false) // BP8000
    // 非対話時はBP最大を選ぶので、interactive=trueでVANILLAを指定する
    s1.interactiveTargets = true
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "6a nextPhase")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "6a 発動")
    assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: attacker.instanceId }) === null, "6a 対象選択")
    assert(s1.battle?.attackerInstanceId === attacker.instanceId, "6a attackerがアタック")
    closeFlash(s1)
    const deckBefore1 = s1.players.p2.deck.length
    assert(handleAction(s1, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "6a 自分の別スピリットでブロック")
    closeFlash(s1)
    assert(s1.battle === null, "6a バトル終了")
    assert(s1.players.p2.trashCards.includes(VANILLA), "6a 破壊された個体はトラッシュに置かれる")
    assert(s1.players.p2.deck.length === deckBefore1, "6a 破壊されたのでデッキの下には戻らない")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === blocker.instanceId), "6a ブロッカーは生き残る")

    // 6b: 同BP相打ち
    const s2 = game("fw1-17-block-tie")
    putGw(s2, "p1", APHRODITE, 6)
    const a2 = putSpirit(s2, "p2", VANILLA, 1, true) // BP2000
    const b2 = putSpirit(s2, "p2", VANILLA, 1, false) // BP2000
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "6b nextPhase")
    assert(s2.battle !== null, "6b バトル開始")
    const atkId = s2.battle!.attackerInstanceId
    const blkId = atkId === a2.instanceId ? b2.instanceId : a2.instanceId
    // もしブロック役が疲労側になっていたら回復させておく
    const blkInst = s2.players.p2.field.spirits.find((sp) => sp.instanceId === blkId)!
    blkInst.isRested = false
    closeFlash(s2)
    const deckBefore2 = s2.players.p2.deck.length
    assert(handleAction(s2, "p2", { type: "block", instanceId: blkId }) === null, "6b 同BPブロック")
    closeFlash(s2)
    assert(s2.battle === null, "6b バトル終了")
    assert(s2.players.p2.field.spirits.length === 0, "6b 相打ちで両方破壊")
    assert(s2.players.p2.trashCards.filter((id) => id === VANILLA).length === 2, "6b 2体ともトラッシュに置かれる")
    assert(s2.players.p2.deck.length === deckBefore2, "6b 破壊されたのでデッキの下に戻らない")
}

console.log("=== 7. FW1-17: アタック時効果不発・使用者側アタック後バースト発動(Q22978)・双方の効果免疫 ===")
{
    const s = game("fw1-17-q22978")
    putGw(s, "p1", APHRODITE, 6)
    placeBurst(s, "p1", ATTACK_AFTER_BURST)
    const p1Sp = putSpirit(s, "p1", VANILLA, 1) // バーストのBP+3000を受ける確認用
    const oppSp = putSpirit(s, "p2", ON_ATTACK_SPIRIT, 2, true) // Lv2: アタック時デッキ下1ドロー
    s.players.p2.hand = [YELLOW_MAGIC] // 持ち主自身のBP+4000マジックも受けない確認用
    const p2HandBefore = s.players.p2.hand.length
    const p2DeckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "nextPhase")
    assert(s.battle?.attackerInstanceId === oppSp.instanceId, "ON_ATTACK_SPIRITがアタック")
    // アタック時ドローが発揮されない
    assert(s.players.p2.hand.length === p2HandBefore && s.players.p2.deck.length === p2DeckBefore, "アタック時効果が発揮されていない")
    // Q22978: 使用者側(p1)の「相手のスピリットのアタック後」バーストが発動した（p1SpがBP+3000されている）
    assert(s.players.p1.burst === null, "Q22978: 使用者側のアタック後バーストが発動した")
    assert(effectiveBp(s, "p1", p1Sp) === 4000, `バースト効果でp1スピリットがBP4000（実際: ${effectiveBp(s, "p1", p1Sp)}）`)
    // 持ち主自身のフラッシュマジック（BP+4000）も「この効果以外を受けない」で効かない
    const bpBefore = effectiveBp(s, "p2", oppSp)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSp.instanceId }) === null, "持ち主がフラッシュマジック使用")
    assert(effectiveBp(s, "p2", oppSp) === bpBefore, `持ち主自身のマジック効果も受けない（期待:${bpBefore} 実際:${effectiveBp(s, "p2", oppSp)}）`)
}

console.log("=== 8. FW1-17: Q22981 持ち主がアタック中スピリットのコアでフラッシュ支払い→消滅でバトル終了 ===")
{
    const s = game("fw1-17-q22981")
    putGw(s, "p1", APHRODITE, 6)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, true)
    s.players.p2.reserve = 4 // YELLOW_MAGICはコスト5（軽減なし）→ 1コア不足なのでoppSpの1コアを使う
    s.players.p2.hand = [YELLOW_MAGIC]
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "nextPhase")
    assert(s.battle?.attackerInstanceId === oppSp.instanceId && s.priorityPlayer === "p2", "p2フラッシュ開始")
    const err = handleAction(s, "p2", {
        type: "castMagic",
        handIndex: 0,
        timing: "flash",
        paySources: [{ instanceId: oppSp.instanceId, count: 1 }],
    })
    assert(err === null, `Q22981 コア支払い失敗: ${err}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "コア0で消滅した")
    assert(s.players.p2.trashCards.includes(VANILLA), "消滅でトラッシュに置かれた")
    closeFlash(s)
    assert(s.battle === null, "消滅後にバトルが終了した")
    assert(s.players.p2.deck.length === deckBefore, "消滅したのでデッキの下に戻らない")
}

console.log("=== 9. FW1-17: Q22977 2枚で別々に指定すると最後の1体だけがアタック（対話選択の再開） ===")
{
    const s = game("fw1-17-q22977", true)
    putGw(s, "p1", APHRODITE, 6)
    putGw(s, "p1", APHRODITE, 6)
    const spA = putSpirit(s, "p2", VANILLA, 1, true)
    const spB = putSpirit(s, "p2", GAKUZOKU_SPIRIT, 1, true)
    putSpirit(s, "p2", VANILLA, 1, true) // 2枚目も対象選択が出るよう候補を2体以上残す
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "nextPhase")
    // 2つのアタックステップ開始時トリガーの順序選択が出たら1つ目を選ぶ
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options !== undefined && s.pendingChoice.options.length >= 2 && !s.pendingChoice.options.includes("発動する")) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "順序選択")
    }
    // 1枚目: 発動→spA指定
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "1枚目発動")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: spA.instanceId }) === null, "1枚目spA指定")
    // まだアタックしていない（2枚目の開始時効果が先）
    assert(s.battle === null, "1枚目直後はまだアタックしていない")
    // 2枚目: 発動→spB指定
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2枚目発動")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: spB.instanceId }) === null, "2枚目spB指定")
    // 開始時効果がすべて終わったので、最後に指定した spB だけがアタックする
    assert(s.battle !== null && s.battle.attackerInstanceId === spB.instanceId, `Q22977: 最後に指定したspBだけがアタック（実際: ${s.battle?.attackerInstanceId}）`)
    // spA にも「効果発揮できない・受けない」は残っている
    assert(spA.timedEffectsDisabled === true && spA.immuneToAllThisTurn === true, "先に指定したspAも効果発揮不可・受けないが残る")
    assert(spB.timedEffectsDisabled === true && spB.immuneToAllThisTurn === true, "spBも効果発揮不可・受けない")
}

console.log("=== 10. FW1-17: アタック不可の個体はアタックせずデッキの下にも戻らない ===")
{
    const s = game("fw1-17-cant-attack")
    putGw(s, "p1", APHRODITE, 6)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, true)
    s.timedEffects.push({
        content: [{ type: "cantAttack" }],
        target: { kind: "instance", instanceId: oppSp.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "nextPhase")
    assert(s.battle === null, "アタック不可のためバトルは起きない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "フィールドに残る")
    assert(s.players.p2.deck.length === deckBefore, "デッキの下に戻らない")
    assert(oppSp.timedEffectsDisabled === true && oppSp.immuneToAllThisTurn === true, "効果発揮不可・受けないは掛かっている")
}

console.log("=== 11. FW1-17: Q22980 ステップ途中の【界放：1】からはアタックしない ===")
{
    const s = game("fw1-17-q22980")
    putGw(s, "p1", APHRODITE, 3) // コア3なのでアタックステップ開始時の【神技：6】は払えず不発
    const roro = putSpirit(s, "p1", GRAN_RORO, 3) // Lv2: アタック時【界放：1】
    const oppSp = putSpirit(s, "p2", VANILLA, 1, true)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "nextPhase")
    assert(s.battle === null, "開始時はコア不足で不発")
    // roro がアタックし、【界放：1】でアプロディーテの【神技：6】を発揮
    assert(handleAction(s, "p1", { type: "attack", instanceId: roro.instanceId }) === null, "グラン・ロロがアタック")
    assert(oppSp.timedEffectsDisabled === true && oppSp.immuneToAllThisTurn === true, "Q22980: 効果発揮不可・受けないは適用される")
    assert(s.battle?.attackerInstanceId === roro.instanceId, "Q22980: ステップ途中の発揮なので相手のアタックは起きない")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "グラン・ロロのバトルを完了")
    assert(s.battle === null, "バトル終了後も相手のアタックは起きない")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "デッキの下にも戻らない")
}

console.log("=== 12. FW1-17: Q22984 アタック回数カウント＆強制アタック後の使用者通常アタック ===")
{
    // 12a: Q22984 強制アタック後に使用者がアタックせずターン終了 → BS47-CP04が発火
    const s1 = game("fw1-17-q22984")
    putGw(s1, "p1", APHRODITE, 6)
    const oppTarget = putSpirit(s1, "p2", VANILLA, 1, true)
    const miblock = putSpirit(s1, "p2", MIBLOCK, 1, false)
    s1.interactiveTargets = true
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "12a nextPhase")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "12a 発動")
    assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppTarget.instanceId }) === null, "12a 対象選択")
    s1.interactiveTargets = false
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "12a ライフ受け")
    assert(s1.attacksThisTurn === 0, `Q22984: ターンプレイヤーのアタック回数は0のまま（実際: ${s1.attacksThisTurn}）`)
    const p1LifeBefore = s1.players.p1.life
    assert(handleAction(s1, "p1", { type: "endTurn" }) === null, "12a ターン終了")
    assert(s1.players.p1.life === p1LifeBefore - 1, `Q22984: BS47-CP04が発火してp1ライフ-1（miblock=${miblock.instanceId}, 前:${p1LifeBefore} 後:${s1.players.p1.life}）`)

    // 12b: 強制アタック終了後、使用者は普通にアタックできる
    const s2 = game("fw1-17-user-attack-after")
    putGw(s2, "p1", APHRODITE, 6)
    const p1Sp = putSpirit(s2, "p1", VANILLA, 1, false)
    putSpirit(s2, "p2", VANILLA, 1, true)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "12b nextPhase")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "12b 強制アタック完了")
    const p2LifeBefore = s2.players.p2.life
    assert(handleAction(s2, "p1", { type: "attack", instanceId: p1Sp.instanceId }) === null, "12b 使用者の通常アタック")
    assert(s2.attacksThisTurn === 1, "使用者の通常アタックでattacksThisTurn=1")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "12b 通常アタック完了")
    assert(s2.players.p2.life === p2LifeBefore - 1, "通常アタックでp2ライフが1減る")
}

console.log("=== 13. FW1-17: AIが使用者・持ち主のどちらでも止まらずに進む ===")
{
    const s = game("fw1-17-ai", true)
    putGw(s, "p1", APHRODITE, 6)
    putSpirit(s, "p1", VANILLA, 1, false)
    putSpirit(s, "p2", VANILLA, 1, true)
    putSpirit(s, "p2", VANILLA, 1, false)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "AIテスト nextPhase")
    let steps = 0
    while (s.turn === 3 && !s.winner && steps < 40) {
        const actor: PlayerId | null =
            s.pendingChoice ? s.pendingChoice.pid
            : s.isFlashTiming ? s.priorityPlayer
            : s.battle && !s.battle.blockerInstanceId ? (s.battle.defenderPid ?? "p2")
            : s.turnPlayer
        const move = decideAiAction(s, actor)
        assert(move !== null, `AI(${actor})の手が空になった（step=${steps} phase=${s.phase} battle=${Boolean(s.battle)}）`)
        const err = handleAction(s, actor, move!.action)
        assert(err === null, `AI(${actor})の手がエラー: ${err} action=${JSON.stringify(move!.action)}`)
        steps++
    }
    assert(s.turn > 3 || s.winner !== null, `AIが止まらずターン進行を完了すべき（turn=${s.turn} steps=${steps}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2219）")
