// smoke パート2027（神煌臨編 BS44-u11：創界神周辺11枚＋BS44-026 のこのターンLv1コスト0召喚）
import { assert, createGame, createInstance, currentLevel, destroySpirit, enableSoulCore, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { summonDenial } from "../../server/src/logic/summonGate"
import { instMinLevelCores } from "../../shared/rules/level"
import { attachBrave } from "../../server/src/logic/brave"

const APOLLON = "BS44-X07" // 創界神アポローン（赤・オリン）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・エジット）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・オリン）
const LOLO = "BS44-XX02" // 創界神ロロ（6色）

const RED_KAIWATARI = "BS44-006" // シャーマント・ヒヒ（赤・界渡・コスト3）
const RED_KASHIN = "BS44-X01" // 太陽神星龍アポロヴルム（赤・化神）
const PURPLE_KAIWATARI = "BS44-021" // デスマスクナイト（紫・界渡・コスト5）
const PURPLE_KASHIN = "BS44-024" // 死蠍王メネスコルピオ（紫・化神）
const WHITE_KASHIN = "BS44-X04" // 月天神獣ファナテック・エルク（白・化神）
const WHITE_HOST = "BS44-041" // ザニーガン Mk-X（白・コスト4）
const PIRATE = "BS44-062" // さすらいの砂海賊キャプテン・ザトウ（青・「砂海」「海賊」を含む）
const SAND_SEA = "BS44-058" // 砂海の獣人ドルカスガゼル（青・「砂海」を含む）
const PURPLE_NORMAL_NEXUS = "BS01-104" // 千本槍の古戦場（紫・通常ネクサス）
const RED_NORMAL_NEXUS = "BS01-101" // 古龍の縄張り（赤・通常ネクサス）
const DINO = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SNAKE = "BS01-034" // バイ・パイソン（紫・コスト3）
const KOURIN_PURPLE = "BS40-019" // 煌臨：紫＆コスト3以上
const IMMUNE_BURST = "BS44-012" // 超弩級星艦シュバルツシルト・ドラゴン（トラッシュ星竜でセット中相手効果耐性＋ライフ減少後バースト）
const NORMAL_BURST = "BS44-026" // 相手によるスピリット破壊後バースト
const COST7_PURPLE = "BS44-026" // コスト7・紫

// 対象11枚
const C005 = "BS44-005" // ゴッドシーカー・アルファレジオン
const C014 = "BS44-014" // マミーヘディレス
const C018 = "BS44-018" // ゴッドシーカー・ハジャルコブラ
const C021 = "BS44-021" // デスマスクナイト
const C026 = "BS44-026" // 魔界宰相リネゲイダ
const C036 = "BS44-036" // フトレイフ・ヘッジホッグ
const C040 = "BS44-040" // ゴッドシーカー・ネガズボック
const C056 = "BS44-056" // 神世界の案内人トリックスター
const C065 = "BS44-065" // 砂海賊王ゼブエフラー
const C067 = "BS44-067" // ドラグ・パルサー
const C070 = "BS44-070" // ボウガンナーイーグル

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p1.field.combinedBraves = []
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    s.players.p1.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p2.field.combinedBraves = []
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    s.players.p2.reserve = 10
    s.players.p2.trashCores = 0
    refreshLevelAsOverrides(s)
    return s
}

function addSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function addGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function addNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0, rested = false): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}: handleAction 失敗: ${err}`)
}

// ---------------------------------------------------------------------------
// 1. BS44-005 ゴッドシーカー・アルファレジオン（e1召喚・e2破壊・e3ノーコスト召喚禁止）
// ---------------------------------------------------------------------------
{
    const s = game("u11-005")
    s.players.p1.hand = [C005]
    s.players.p1.deck = [APOLLON, RED_KAIWATARI, DINO, SNAKE]
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-005召喚")
    assert(s.players.p1.hand.includes(APOLLON) && s.players.p1.hand.includes(RED_KAIWATARI), "BS44-005-e1: アポローン＋赤界渡を手札へ")
    assert(!s.players.p1.hand.includes(DINO) && s.players.p1.deck.at(-1) === DINO, "BS44-005-e1: 対象外はデッキ下へ")

    // e3: バースト以外の無償召喚は禁止・バースト召喚は許可
    assert(summonDenial(s, { pid: "p2", cardId: DINO, from: "hand", cause: "effect" }) !== null, "BS44-005-e3: バースト以外の無償召喚禁止")
    assert(summonDenial(s, { pid: "p2", cardId: DINO, from: "burst", cause: "effect", viaBurstAction: true }) === null, "BS44-005-e3: バースト召喚は許可")

    // e2: 破壊時にも3枚オープン回収
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C005)!
    s.players.p1.hand = []
    s.players.p1.deck = [APOLLON, RED_KASHIN, DINO, SNAKE]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["purple"] })
    assert(s.players.p1.hand.includes(APOLLON) && s.players.p1.hand.includes(RED_KASHIN), "BS44-005-e2: 破壊時にもアポローン＋赤化神を回収")
}

// ---------------------------------------------------------------------------
// 2. BS44-014 マミーヘディレス（e1: 相手による破壊時エジット創界神へコア+1）
// ---------------------------------------------------------------------------
{
    // 働く：相手による破壊時 → エジット創界神へ+1、オリン創界神は対象外
    const s = game("u11-014-ok")
    const mummy = addSpirit(s, "p1", C014, 1)
    const osiris = addGw(s, "p1", OSIRIS, 0)
    const apollon = addGw(s, "p1", APOLLON, 0)
    destroySpirit(s, "p1", mummy.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(osiris.cores === 1, `BS44-014-e1: 相手による破壊でエジット創界神+1（実際=${osiris.cores}）`)
    assert(apollon.cores === 0, "BS44-014-e1: 非エジット創界神には置かれない")

    // 働かない：自分の効果による破壊では発揮しない
    const s2 = game("u11-014-ng")
    const mummy2 = addSpirit(s2, "p1", C014, 1)
    const osiris2 = addGw(s2, "p1", OSIRIS, 0)
    destroySpirit(s2, "p1", mummy2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["purple"] })
    assert(osiris2.cores === 0, "BS44-014-e1: 自分の効果による破壊では発揮しない")
}

// ---------------------------------------------------------------------------
// 3. BS44-018 ゴッドシーカー・ハジャルコブラ（e1召喚・e2破壊・e3ノーコスト召喚禁止）
// ---------------------------------------------------------------------------
{
    const s = game("u11-018")
    s.players.p1.hand = [C018]
    s.players.p1.deck = [OSIRIS, PURPLE_KAIWATARI, DINO, SNAKE]
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-018召喚")
    assert(s.players.p1.hand.includes(OSIRIS) && s.players.p1.hand.includes(PURPLE_KAIWATARI), "BS44-018-e1: オシリス＋紫界渡を手札へ")
    assert(summonDenial(s, { pid: "p1", cardId: DINO, from: "hand", cause: "effect" }) !== null, "BS44-018-e3: ノーコスト召喚禁止")

    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C018)!
    s.players.p1.hand = []
    s.players.p1.deck = [OSIRIS, PURPLE_KASHIN, DINO, SNAKE]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s.players.p1.hand.includes(OSIRIS) && s.players.p1.hand.includes(PURPLE_KASHIN), "BS44-018-e2: 破壊時にもオシリス＋紫化神を回収")
}

// ---------------------------------------------------------------------------
// 4. BS44-021 デスマスクナイト（e1召喚時トラッシュ紫通常ネクサス配置・e2 Lv2アタック時ネクサス数ぶんコア除去）
// ---------------------------------------------------------------------------
{
    // e1 働く：トラッシュの創界神(OSIRIS)と赤ネクサスは避けて紫通常ネクサスを配置
    const s = game("u11-021-e1")
    s.players.p1.hand = [C021]
    s.players.p1.trashCards = [OSIRIS, RED_NORMAL_NEXUS, PURPLE_NORMAL_NEXUS]
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-021召喚")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === PURPLE_NORMAL_NEXUS), "BS44-021-e1: トラッシュの紫通常ネクサスを配置")
    assert(s.players.p1.field.grandwalkers.length === 0 && s.players.p1.trashCards.includes(OSIRIS), "BS44-021-e1: 創界神ネクサスは配置対象外")

    // e1 働かない：トラッシュに創界神ネクサスしかなければ配置しない
    const sNg = game("u11-021-e1-ng")
    sNg.players.p1.hand = [C021]
    sNg.players.p1.trashCards = [OSIRIS]
    act(sNg, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-021召喚(創界神のみ)")
    assert(sNg.players.p1.field.nexuses.length === 0 && sNg.players.p1.field.grandwalkers.length === 0, "BS44-021-e1: 創界神のみなら不発")

    // e2 働く：Lv2アタック時、通常ネクサス1＋創界神ネクサス1＝合計2つ → 2個コア除去（Q618）
    const s2 = game("u11-021-e2")
    const dmk = addSpirit(s2, "p1", C021, 3) // Lv2
    addNexus(s2, "p1", PURPLE_NORMAL_NEXUS, 0)
    addGw(s2, "p1", OSIRIS, 1)
    const foe = addSpirit(s2, "p2", DINO, 4)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: dmk.instanceId }, "BS44-021 Lv2アタック")
    assert(foe.cores === 2, `BS44-021-e2: 通常ネクサス+創界神=2つで2個除去（残=${foe.cores}）`)

    // e2 働かない：Lv1では発揮しない
    const s3 = game("u11-021-e2-lv1")
    const dmk1 = addSpirit(s3, "p1", C021, 1) // Lv1
    addNexus(s3, "p1", PURPLE_NORMAL_NEXUS, 0)
    const foe3 = addSpirit(s3, "p2", DINO, 4)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: dmk1.instanceId }, "BS44-021 Lv1アタック")
    assert(foe3.cores === 4, "BS44-021-e2: Lv1では発揮しない")
}

// ---------------------------------------------------------------------------
// 5. BS44-026 魔界宰相リネゲイダ（e1バースト Lv1コスト0召喚＆Q7187＆Q7188、e2アタック時、e3ブロック時）
// ---------------------------------------------------------------------------
{
    // 働く＋Q7187：相手による破壊後バースト → 紫コスト6以下2体を1コストずつ支払いコア0個で召喚（場に残る）、コスト7や他色は対象外、自身も召喚
    const s = game("u11-026-burst")
    s.players.p1.burst = C026
    s.players.p1.reserve = 5
    const victim = addSpirit(s, "p1", DINO, 1)
    s.players.p1.trashCards = [SNAKE, PURPLE_KAIWATARI, COST7_PURPLE, DINO]
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    const summonedSnake = s.players.p1.field.spirits.find((x) => x.cardId === SNAKE)
    const summonedDmk = s.players.p1.field.spirits.find((x) => x.cardId === PURPLE_KAIWATARI)
    const summonedSelf = s.players.p1.field.spirits.find((x) => x.cardId === C026)
    assert(summonedSnake !== undefined && summonedDmk !== undefined, "BS44-026-e1: トラッシュからコスト6以下の紫2体を召喚")
    assert(summonedSnake!.cores === 0 && summonedDmk!.cores === 0, `BS44-026-e1(Q7187): コア0個で召喚して場に残る（cores=${summonedSnake!.cores},${summonedDmk!.cores}）`)
    assert(currentLevel(summonedSnake!).level === 1 && instMinLevelCores(summonedSnake!) === 0, "BS44-026-e1: このターンの間Lv1コスト0")
    assert(summonedSelf !== undefined, "BS44-026-e1: 効果発揮後にリネゲイダ自身も無償召喚")
    assert(s.players.p1.trashCards.includes(COST7_PURPLE) && s.players.p1.trashCards.includes(DINO), "BS44-026-e1: コスト7紫や赤スピリットは召喚されない")
    // 2体 × 1コスト + リネゲイダ維持コア1個 = リザーブ5→2（破壊されたvictimのコア1個がリザーブに戻る分を含め 5+1-2-1 = 3）
    assert(s.players.p1.reserve === 3, `BS44-026-e1: 1コストずつ支払い確認（reserve=${s.players.p1.reserve}）`)

    // Q7188：召喚されたスピリットに《煌臨》しても、エンドステップに破壊される
    enableSoulCore(s)
    s.players.p1.hand = [KOURIN_PURPLE]
    s.phase = "attack"
    s.turnPlayer = "p1"
    const attacker = addSpirit(s, "p1", DINO, 1)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId }, "Q7188用アタック")
    // 相手フラッシュパス → 自分フラッシュで《煌臨》
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: summonedDmk!.instanceId }, "BS40-019を煌臨")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === summonedDmk!.instanceId && x.cardId === KOURIN_PURPLE), "Q7188: 煌臨成立")
    // フラッシュ終了→ライフ受け→エンドステップへ進める
    act(s, "p2", { type: "pass" }, "p2フラッシュパス2")
    act(s, "p1", { type: "pass" }, "p1フラッシュパス")
    act(s, "p2", { type: "takeLife" }, "ライフ受け")
    act(s, "p1", { type: "endTurn" }, "エンドステップへ")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === summonedSnake!.instanceId), "BS44-026-e1: エンドステップに召喚スピリットが破壊される")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === summonedDmk!.instanceId), "BS44-026-e1(Q7188): 煌臨後でもエンドステップに破壊される")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === summonedSelf!.instanceId), "BS44-026-e1: リネゲイダ自身はエンドステップに破壊されない")
}

// 5b. BS44-026 対話モード（コア0個（Lv1）の選択肢）＋ターン終了で levelCostSet が切れる確認＋不発確認
{
    const s = game("u11-026-interactive", true)
    s.players.p1.burst = C026
    s.players.p1.reserve = 3
    const victim = addSpirit(s, "p1", DINO, 1)
    s.players.p1.trashCards = [SNAKE]
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    // バースト発動確認
    assert(s.pendingChoice !== null, "BS44-026対話: バースト発動確認が立つ")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }, "バースト発動承諾")
    // トラッシュから1枚目を選ぶ
    assert(s.pendingChoice !== null, "BS44-026対話: トラッシュ選択が立つ")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "SNAKEを選択")
    // 置くコアの数に「コア0個（Lv1）」がある
    assert(s.pendingChoice !== null && s.pendingChoice.options!.includes("コア0個（Lv1）"), `BS44-026対話: コア0個（Lv1）が選択肢にある（options=${JSON.stringify(s.pendingChoice?.options)}）`)
    act(s, "p1", { type: "resolveChoice", option: "コア0個（Lv1）" }, "コア0個（Lv1）を選択")
    // リネゲイダ自身の置くコア数選択
    if (s.pendingChoice !== null) {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }, "リネゲイダ置くコア選択")
    }
    const snake = s.players.p1.field.spirits.find((x) => x.cardId === SNAKE)
    assert(snake !== undefined && snake.cores === 0, "BS44-026対話: コア0個で召喚完了")

    // 働かない：自分の効果による破壊ではバースト発動しない
    const sNg = game("u11-026-own-destroy")
    sNg.players.p1.burst = C026
    const v2 = addSpirit(sNg, "p1", DINO, 1)
    destroySpirit(sNg, "p1", v2.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["purple"] })
    assert(sNg.players.p1.burst === C026, "BS44-026-e1: 自分の効果による破壊ではバースト発動しない")

    // levelCostSet はターン終了時に切れて維持コアが元に戻る
    const sExpire = game("u11-026-expire")
    const sp = addSpirit(sExpire, "p1", SNAKE, 0)
    sExpire.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "instance", instanceId: sp.instanceId },
        content: [{ type: "levelCostSet", level: 1, value: 0 }],
        until: "turn",
    })
    refreshLevelAsOverrides(sExpire)
    assert(instMinLevelCores(sp) === 0, "levelCostSet: ターン中はLv1コスト0")
    sExpire.phase = "attack"
    act(sExpire, "p1", { type: "endTurn" }, "ターン終了")
    assert(!sExpire.players.p1.field.spirits.includes(sp), "levelCostSet: ターン終了で切れ、コア0個のため消滅する")
}

// 5c. BS44-026 e2（Lv2アタック時）＆ e3（Lv2ブロック時）
{
    const s = game("u11-026-e2-e3")
    const p1Sp = addSpirit(s, "p1", C026, 3) // Lv2
    const p2Sp = addSpirit(s, "p2", C026, 3) // Lv2
    const p1Other = addSpirit(s, "p1", DINO, 3)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: p1Sp.instanceId }, "BS44-026 Lv2アタック")
    assert(p2Sp.cores === 2, `BS44-026-e2: Lv2アタック時で相手コア1個除去（残=${p2Sp.cores}）`)
    // p2がコアを3個に戻してブロック（Lv2ブロック時を確認）
    p2Sp.cores = 3
    refreshLevelAsOverrides(s)
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "pass" }, "p1パス")
    act(s, "p2", { type: "block", instanceId: p2Sp.instanceId }, "BS44-026 Lv2ブロック")
    assert(p1Other.cores === 2 || p1Sp.cores === 2, "BS44-026-e3: Lv2ブロック時で相手コア1個除去")
}

// ---------------------------------------------------------------------------
// 6. BS44-036 フトレイフ・ヘッジホッグ（e1: 相手アタックステップフラッシュ）
// ---------------------------------------------------------------------------
{
    // 働く：相手アタックステップのフラッシュで自身をデッキ下に戻し、創界神アルテミスへコア+1
    const s = game("u11-036-ok")
    const hog = addSpirit(s, "p1", C036, 1)
    const artemis = addGw(s, "p1", ARTEMIS, 0)
    const apollon = addGw(s, "p1", APOLLON, 0)
    const foe = addSpirit(s, "p2", DINO, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: foe.instanceId }, "相手アタック")
    act(s, "p1", { type: "activateAbility", instanceId: hog.instanceId, effectId: "BS44-036-e1" }, "BS44-036フラッシュ起動")
    assert(!s.players.p1.field.spirits.includes(hog) && s.players.p1.deck.at(-1) === C036, "BS44-036-e1: 自身がデッキ下に戻る")
    assert(artemis.cores === 1 && apollon.cores === 0, "BS44-036-e1: 創界神アルテミスのみコア+1")

    // 働かない：自分のアタックステップでは起動できない
    const sNg = game("u11-036-ng")
    const hog2 = addSpirit(sNg, "p1", C036, 1)
    addGw(sNg, "p1", ARTEMIS, 0)
    sNg.turnPlayer = "p1"
    sNg.phase = "attack"
    act(sNg, "p1", { type: "attack", instanceId: hog2.instanceId }, "自分アタック")
    act(sNg, "p2", { type: "pass" }, "p2パス")
    assert(handleAction(sNg, "p1", { type: "activateAbility", instanceId: hog2.instanceId, effectId: "BS44-036-e1" }) !== null, "BS44-036-e1: 自分のアタックステップでは起動不可")
}

// ---------------------------------------------------------------------------
// 7. BS44-040 ゴッドシーカー・ネガズボック（e1召喚・e2破壊・e3ノーコスト召喚禁止）
// ---------------------------------------------------------------------------
{
    const s = game("u11-040")
    s.players.p1.hand = [C040]
    s.players.p1.deck = [DINO, SNAKE, DINO, ARTEMIS, WHITE_KASHIN, DINO, SNAKE]
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-040召喚")
    assert(s.players.p1.hand.includes(ARTEMIS) && s.players.p1.hand.includes(WHITE_KASHIN), "BS44-040-e1: 6枚オープンでアルテミス＋白化神を回収")
    assert(summonDenial(s, { pid: "p2", cardId: DINO, from: "hand", cause: "effect" }) !== null, "BS44-040-e3: ノーコスト召喚禁止")

    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C040)!
    s.players.p1.hand = []
    s.players.p1.deck = [DINO, DINO, DINO, DINO, ARTEMIS, WHITE_KASHIN, SNAKE]
    destroySpirit(s, "p1", sp.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s.players.p1.hand.includes(ARTEMIS) && s.players.p1.hand.includes(WHITE_KASHIN), "BS44-040-e2: 破壊時6枚オープン回収")
}

// ---------------------------------------------------------------------------
// 8. BS44-056 神世界の案内人トリックスター（e1召喚時5枚全回収・e2 Lv3アタック時創界神2コアで界渡アンブロ）
// ---------------------------------------------------------------------------
{
    // e1: 創界神2枚＋界渡スピリット1枚をすべて手札へ、非界渡スピリットと通常ネクサスはデッキ下へ
    const s = game("u11-056-e1")
    s.players.p1.hand = [C056]
    s.players.p1.deck = [APOLLON, LOLO, RED_KAIWATARI, DINO, PURPLE_NORMAL_NEXUS, SNAKE]
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-056召喚")
    assert(s.players.p1.hand.includes(APOLLON) && s.players.p1.hand.includes(LOLO) && s.players.p1.hand.includes(RED_KAIWATARI), "BS44-056-e1: 創界神すべて＋界渡スピリットすべてを手札へ")
    assert(!s.players.p1.hand.includes(DINO) && !s.players.p1.hand.includes(PURPLE_NORMAL_NEXUS), "BS44-056-e1: 対象外は手札に加わらない")

    // e2 働く：Lv3アタック時、2つの創界神から1個ずつ計2個ボイドへ払い（Q1165）、界渡スピリットすべてアンブロ、非界渡はブロック可
    const s2 = game("u11-056-e2")
    const trick = addSpirit(s2, "p1", C056, 3) // Lv3
    const kai = addSpirit(s2, "p1", RED_KAIWATARI, 1)
    const nonKai = addSpirit(s2, "p1", DINO, 1)
    const gw1 = addGw(s2, "p1", APOLLON, 1)
    const gw2 = addGw(s2, "p1", LOLO, 1)
    const blocker = addSpirit(s2, "p2", DINO, 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: trick.instanceId }, "BS44-056 Lv3アタック")
    assert(gw1.cores === 0 && gw2.cores === 0, "BS44-056-e2: 2つの創界神から計2コアをボイドへ")
    assert(canBlock(s2, "p2", blocker, "p1", trick) !== null, "BS44-056-e2: 界渡のトリックスターはブロックされない")
    assert(canBlock(s2, "p2", blocker, "p1", kai) !== null, "BS44-056-e2: 他の界渡スピリットもブロックされない")
    assert(canBlock(s2, "p2", blocker, "p1", nonKai) === null, "BS44-056-e2: 非界渡スピリットはブロックできる")

    // e2 働かない：創界神コアが1個しかないと払えずアンブロにならない
    const s3 = game("u11-056-e2-ng")
    const trick3 = addSpirit(s3, "p1", C056, 3)
    addGw(s3, "p1", APOLLON, 1)
    const blocker3 = addSpirit(s3, "p2", DINO, 1)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: trick3.instanceId }, "BS44-056 コア不足アタック")
    assert(canBlock(s3, "p2", blocker3, "p1", trick3) === null, "BS44-056-e2: コア2個未満なら不発でブロック可")
}

// ---------------------------------------------------------------------------
// 9. BS44-065 砂海賊王ゼブエフラー（e1召喚時相手創界神-1・e2フラッシュ通常ネクサス疲労で回復・e3バースト耐性）
// ---------------------------------------------------------------------------
{
    // e1: 相手の創界神コア1個をボイドへ
    const s = game("u11-065-e1")
    s.players.p1.hand = [C065]
    const oppGw = addGw(s, "p2", APOLLON, 2)
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-065召喚")
    assert(oppGw.cores === 1, `BS44-065-e1: 相手の創界神コア-1（残=${oppGw.cores}）`)

    // e2 働く：自分の通常ネクサスを疲労させて「砂海」スピリットを回復
    const s2 = game("u11-065-e2")
    const zebu = addSpirit(s2, "p1", C065, 1)
    const sand = addSpirit(s2, "p1", SAND_SEA, 1, true)
    const nx = addNexus(s2, "p1", PURPLE_NORMAL_NEXUS, 0)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: zebu.instanceId }, "アタック宣言")
    act(s2, "p2", { type: "pass" }, "p2パス")
    act(s2, "p1", { type: "activateAbility", instanceId: zebu.instanceId, effectId: "BS44-065-e2" }, "BS44-065フラッシュ起動")
    assert(nx.isRested, "BS44-065-e2: 通常ネクサスが疲労する")
    assert(!sand.isRested || !zebu.isRested, "BS44-065-e2: 海賊/砂海スピリットが回復する")

    // e2 働かない：創界神ネクサスだけでは疲労コストを払えない（GRANDWALKER_TARGETS）
    const s2Ng = game("u11-065-e2-gw")
    const zebuNg = addSpirit(s2Ng, "p1", C065, 1)
    addSpirit(s2Ng, "p1", SAND_SEA, 1, true)
    addGw(s2Ng, "p1", APOLLON, 3)
    s2Ng.phase = "attack"
    act(s2Ng, "p1", { type: "attack", instanceId: zebuNg.instanceId }, "アタック宣言(創界神のみ)")
    act(s2Ng, "p2", { type: "pass" }, "p2パス")
    assert(handleAction(s2Ng, "p1", { type: "activateAbility", instanceId: zebuNg.instanceId, effectId: "BS44-065-e2" }) !== null, "BS44-065-e2: 創界神のみではネクサス疲労コストを払えない")

    // e3: Lv2-3 の間「海賊」「砂海」スピリットは相手のバースト効果を受けない（非対象やLv1は受ける）
    const s3 = game("u11-065-e3")
    const zebuLv2 = addSpirit(s3, "p1", C065, 2) // Lv2
    const pirate = addSpirit(s3, "p1", PIRATE, 1)
    const nonPirate = addSpirit(s3, "p1", DINO, 1)
    s3.players.p2.burst = IMMUNE_BURST // ライフ減少後 BP13000以下2体破壊
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: zebuLv2.instanceId }, "BS44-065 Lv2アタック")
    act(s3, "p2", { type: "pass" }, "p2パス")
    act(s3, "p1", { type: "pass" }, "p1パス")
    act(s3, "p2", { type: "takeLife" }, "ライフ減少→バースト発動")
    assert(s3.players.p1.field.spirits.includes(zebuLv2) && s3.players.p1.field.spirits.includes(pirate), "BS44-065-e3: 海賊/砂海スピリットは相手バースト効果を受けない")
    assert(!s3.players.p1.field.spirits.includes(nonPirate), "BS44-065-e3: 非海賊/砂海スピリットは相手バーストで破壊される")
}

// ---------------------------------------------------------------------------
// 10. BS44-067 ドラグ・パルサー（e1召喚時オリン創界神+1・e2合体中アタック時破壊→ターン1回復）
// ---------------------------------------------------------------------------
{
    // e1: オリン創界神+1（エジット対象外）
    const s = game("u11-067-e1")
    s.players.p1.hand = [C067]
    const apollon = addGw(s, "p1", APOLLON, 0)
    const osiris = addGw(s, "p1", OSIRIS, 0)
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-067召喚")
    assert(apollon.cores === 1 && osiris.cores === 0, "BS44-067-e1: オリン創界神のみコア+1")

    // e2: 合体中アタック時 BP以下破壊→ターン1回回復、2回目アタックでは破壊しても回復しない
    const s2 = game("u11-067-e2")
    const host = addSpirit(s2, "p1", RED_KAIWATARI, 1) // コスト3・BP3000 + ブレイヴ+3000 = 6000
    const brave = createInstance(C067, 1, 0)
    attachBrave(s2, "p1", host, brave)
    refreshLevelAsOverrides(s2)
    const foe1 = addSpirit(s2, "p2", DINO, 1)
    const foe2 = addSpirit(s2, "p2", SNAKE, 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host.instanceId }, "BS44-067合体アタック1回目")
    assert(!s2.players.p2.field.spirits.includes(foe1) || !s2.players.p2.field.spirits.includes(foe2), "BS44-067-e2: 1回目アタックで相手1体破壊")
    assert(!host.isRested, "BS44-067-e2: 破壊成功でターン1回回復")
    // バトル終了後2回目アタック
    act(s2, "p2", { type: "pass" }, "p2パス")
    act(s2, "p1", { type: "pass" }, "p1パス")
    act(s2, "p2", { type: "takeLife" }, "ライフ受け")
    act(s2, "p1", { type: "attack", instanceId: host.instanceId }, "BS44-067合体アタック2回目")
    assert(s2.players.p2.field.spirits.length === 0, "BS44-067-e2: 2回目アタックでも破壊は発揮する")
    assert(host.isRested, "BS44-067-e2: 回復はターンに1回なので2回目は回復しない")
}

// ---------------------------------------------------------------------------
// 11. BS44-070 ボウガンナーイーグル（e1召喚時オリン創界神+1・e2合体アタック時・e3合体ブロック時＋Q20640）
// ---------------------------------------------------------------------------
{
    // e1: オリン創界神+1
    const s = game("u11-070-e1")
    s.players.p1.hand = [C070]
    const artemis = addGw(s, "p1", ARTEMIS, 0)
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [] }, "BS44-070召喚")
    assert(artemis.cores === 1, "BS44-070-e1: オリン創界神へコア+1")

    // e2 働く（Q20640）：相手バーストがセット中耐性で残ったとき、相手スピリット1体をデッキ下に戻す
    const s2 = game("u11-070-q20640")
    const host = addSpirit(s2, "p1", WHITE_HOST, 1) // コスト4
    const brave = createInstance(C070, 1, 0)
    attachBrave(s2, "p1", host, brave)
    refreshLevelAsOverrides(s2)
    s2.players.p2.burst = IMMUNE_BURST
    s2.players.p2.burstSet = true
    s2.players.p2.trashCards = [C005] // 星竜スピリットがトラッシュにある→セット中相手効果耐性
    const foe = addSpirit(s2, "p2", DINO, 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host.instanceId }, "BS44-070合体アタック(Q20640)")
    assert(s2.players.p2.burst === IMMUNE_BURST && s2.players.p2.burstSet, "BS44-070-e2(Q20640): 耐性バーストは破棄されずセットされたまま")
    assert(!s2.players.p2.field.spirits.includes(foe) && s2.players.p2.deck.at(-1) === DINO, "BS44-070-e2(Q20640): バーストがセットされたままなので相手スピリット1体をデッキ下へ")

    // e2 働かない：通常バーストは破棄されるため、その後のデッキ下戻しは起きない
    const s2Ng = game("u11-070-normal-burst")
    const hostNg = addSpirit(s2Ng, "p1", WHITE_HOST, 1)
    const braveNg = createInstance(C070, 1, 0)
    attachBrave(s2Ng, "p1", hostNg, braveNg)
    refreshLevelAsOverrides(s2Ng)
    s2Ng.players.p2.burst = NORMAL_BURST
    s2Ng.players.p2.burstSet = true
    const foeNg = addSpirit(s2Ng, "p2", DINO, 1)
    s2Ng.phase = "attack"
    act(s2Ng, "p1", { type: "attack", instanceId: hostNg.instanceId }, "BS44-070合体アタック(通常バースト)")
    assert(s2Ng.players.p2.burst === null && !s2Ng.players.p2.burstSet, "BS44-070-e2: 通常バーストは破棄される")
    assert(s2Ng.players.p2.field.spirits.includes(foeNg), "BS44-070-e2: バーストがセットされていないためデッキ下戻しは起きない")

    // e3: 合体ブロック時にもバースト破棄＋Q20640 デッキ下戻しが働く
    const s3 = game("u11-070-e3")
    const blocker = addSpirit(s3, "p1", WHITE_HOST, 1)
    const brave3 = createInstance(C070, 1, 0)
    attachBrave(s3, "p1", blocker, brave3)
    refreshLevelAsOverrides(s3)
    s3.players.p2.burst = IMMUNE_BURST
    s3.players.p2.burstSet = true
    s3.players.p2.trashCards = [C005]
    const att = addSpirit(s3, "p2", DINO, 1)
    const foeOther = addSpirit(s3, "p2", SNAKE, 1)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    act(s3, "p2", { type: "attack", instanceId: att.instanceId }, "相手アタック")
    act(s3, "p1", { type: "pass" }, "p1パス")
    act(s3, "p2", { type: "pass" }, "p2パス")
    act(s3, "p1", { type: "block", instanceId: blocker.instanceId }, "BS44-070合体ブロック")
    assert(s3.players.p2.burst === IMMUNE_BURST, "BS44-070-e3: 耐性バーストが残る")
    assert(!s3.players.p2.field.spirits.includes(att) || !s3.players.p2.field.spirits.includes(foeOther), "BS44-070-e3: ブロック時にもQ20640で相手スピリット1体をデッキ下へ")
}

console.log("part2027 ok")
