// smoke パート1908（BS41 u11：【装填】SD39-011・合体条件付き SD39-010・《煌臨》条件書き換え BS41-RV007）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const FLUGEL = "SD39-010" // グロリアス・フリューゲル（白・コスト4・ブレイヴ・合体条件コスト3以上）
const BALMUNG = "SD39-011" // 煌龍銃剣ガンズ・バルムンク（白・コスト6・ブレイヴ・【装填】・合体条件コスト5以上）
const VALGRIND = "BS41-RV007" // 鍵鎚のヴァルグリンド（白・コスト4・スピリット・《煌臨》条件書き換え・召喚時バウンス・Lv2虚神最高Lv）

const SEVEN_SWORD = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・《煌臨：コスト4以上》・煌臨時BP7000以下破壊・【煌臨中】Lv2-3バウンス耐性）
const KAMICHU = "BS40-045" // カミチュー（黄・コスト2・《煌臨：コスト2以上》）
const VOLS = "BS41-RV008" // 機神獣インフェニット・ヴォルス（白・コスト10・虚神・《煌臨：コスト6以上＆Lv3》）
const SHEEP_F = "SD39-008" // 防衛の神皇グロリアス・シープType-F（白・コスト7・名前に「シープ」・Lv1 BP9000）
const SIEGFRIED = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・名前に「ジーク」）
const IMAJIN = "BS35-067" // 武龍魔神（赤・コスト5・異魔神ブレイヴ・左右コスト4以上）
const GATLING = "BS01-084" // ガトリングスタンド（白・コスト3・スピリット・Lv1:1/3000）
const COST2_SPIRIT = "BS41-001" // 恐龍同盟 マノブロウサウルス（赤・コスト2・スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FLUGEL).name === "グロリアス・フリューゲル" && getCard(FLUGEL).cost === 4, "SD39-010確認")
    assert(getCard(BALMUNG).name === "煌龍銃剣ガンズ・バルムンク" && getCard(BALMUNG).cost === 6, "SD39-011確認")
    assert(getCard(VALGRIND).name === "鍵鎚のヴァルグリンド" && getCard(VALGRIND).cost === 4, "BS41-RV007確認")
    assert(getCard(SEVEN_SWORD).name === "煌刃皇セブンソードタイガー" && getCard(SEVEN_SWORD).cost === 7, "BS40-009確認")
    assert(getCard(KAMICHU).name === "カミチュー" && getCard(KAMICHU).cost === 2, "BS40-045確認")
    assert(getCard(VOLS).name === "機神獣インフェニット・ヴォルス" && getCard(VOLS).family.includes("虚神"), "BS41-RV008確認")
    assert(getCard(SHEEP_F).name.includes("シープ"), "SD39-008確認")
    assert(getCard(SIEGFRIED).name.includes("ジーク") && getCard(SIEGFRIED).cost === 6, "BS01-X01確認")
    assert(getCard(IMAJIN).name === "武龍魔神" && getCard(IMAJIN).braveKind === "imajin", "BS35-067確認")
    assert(getCard(GATLING).cost === 3 && getCard(GATLING).type === "spirit", "BS01-084確認")
    assert(getCard(COST2_SPIRIT).cost === 2 && getCard(COST2_SPIRIT).type === "spirit", "BS41-001確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins && kourinOrigins.length > 0) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. SD39-011【装填】非対話：スピリット状態ブレイヴへ《煌臨》→自動合体・煌臨元消失・召喚扱いにならない・『煌臨時』発揮・【煌臨中】非発揮 ===")
{
    const s = game("p1908-souten-auto", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const balmung = putSpirit(s, "p1", BALMUNG, 3) // スピリット状態（3コア→BS40-009がLv2になる）
    const oppSmall = putSpirit(s, "p2", VANILLA, 1) // BP1000（BS40-009 の煌臨時で破壊される対象）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SEVEN_SWORD]

    const summonsBefore = s.summonsThisTurn?.p1?.length ?? 0
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: balmung.instanceId }) === null,
        "スピリット状態の SD39-011 に BS40-009 を《煌臨》",
    )

    // SD39-011 が BS40-009 に合体し、煌臨元は空になる（Q1112）
    assert(balmung.cardId === SEVEN_SWORD, "同じ個体が BS40-009 になった")
    assert((balmung.braveRefs?.length ?? 0) === 1, "SD39-011 が合体した")
    const combinedBrave = s.players.p1.field.combinedBraves.find((b) => b.instanceId === balmung.braveRefs![0]!.instanceId)
    assert(combinedBrave?.cardId === BALMUNG, "合体ブレイヴが SD39-011")
    assert((balmung.kourinOrigins?.length ?? 0) === 0, "合体後は煌臨元カードが 0 枚（Q1112）")

    // 召喚ではない（Q1114）
    assert((s.summonsThisTurn?.p1?.length ?? 0) === summonsBefore, "【装填】合体は召喚に数えない（Q1114）")

    // 『煌臨時』は発揮する（Q1116）
    assert(
        s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSmall.instanceId),
        "『煌臨時』効果で相手の BP1000 スピリットが破壊された（Q1116）",
    )

    // 【煌臨中】ではないため BS40-009 の Lv2【煌臨中】バウンス耐性は発揮しない（Q1117）
    assert(currentLevel(balmung).level >= 2, `BS40-009 は Lv2 以上 (got ${currentLevel(balmung).level})`)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(
        s.players.p1.field.spirits.every((sp) => sp.instanceId !== balmung.instanceId),
        "【煌臨中】ではないため相手のバウンス効果で手札に戻った（Q1117）",
    )
    assert(s.players.p1.hand.includes(SEVEN_SWORD), "BS40-009 が手札に戻った")
}

console.log("=== 2. SD39-011【装填】対話モード（interactiveTargets: true）：『煌臨時』より先に合体選択・合体する／しない（Q1113・Q1115） ===")
{
    // 2a: 合体するを選ぶ
    const s = game("p1908-souten-yes", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const balmung = putSpirit(s, "p1", BALMUNG, 3)
    const oppSmall = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: balmung.instanceId }) === null,
        "対話モードで《煌臨》",
    )

    // 『煌臨時』より先に【装填】の確認で止まる（Q1115）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "【装填】の選択肢が出た")
    assert(s.pendingChoice?.options?.includes("合体する") === true, "選択肢に「合体する」がある")
    assert(
        s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId),
        "合体を選ぶ前はまだ『煌臨時』が発揮していない（Q1115）",
    )

    // 「合体する」を選ぶ → 合体後に『煌臨時』が再開し相手スピリット破壊
    assert(
        handleAction(s, "p1", { type: "resolveChoice", option: "合体する" }) === null,
        "【装填】で合体するを選択",
    )
    assert((balmung.braveRefs?.length ?? 0) === 1, "SD39-011 が合体した")
    assert((balmung.kourinOrigins?.length ?? 0) === 0, "煌臨元は空になった")
    assert(
        s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSmall.instanceId),
        "合体後に『煌臨時』が発揮し相手スピリットが破壊された",
    )
}
{
    // 2b: 合体しないを選ぶ → 煌臨元に残り【煌臨中】が維持される（Q1113）
    const s = game("p1908-souten-no", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const balmung = putSpirit(s, "p1", BALMUNG, 3)
    const oppSmall = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: balmung.instanceId }) === null,
        "対話モードで《煌臨》",
    )
    assert(s.pendingChoice !== null, "【装填】の選択肢が出た")

    // 合体しないを選ぶ
    assert(
        handleAction(s, "p1", { type: "resolveChoice", option: "合体しない" }) === null,
        "【装填】で合体しないを選択",
    )
    assert((balmung.braveRefs?.length ?? 0) === 0, "合体していない")
    assert(balmung.kourinOrigins?.includes(BALMUNG) === true, "SD39-011 が煌臨元のまま残っている（Q1113）")
    assert(
        s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSmall.instanceId),
        "『煌臨時』は発揮した",
    )

    // 【煌臨中】なので BS40-009 の Lv2 バウンス耐性が働く
    s.interactiveTargets = false
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === balmung.instanceId),
        "【煌臨中】のため相手のバウンス効果を受けず場に残った",
    )
}

console.log("=== 3. SD39-011【装填】合体条件を満たさないときは聞かず合体しない（Q1118） ===")
{
    const s = game("p1908-souten-cond", true)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const balmung = putSpirit(s, "p1", BALMUNG, 2)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KAMICHU] // コスト2（SD39-011 の合体条件コスト5以上を満たさない）

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: balmung.instanceId }) === null,
        "コスト2の BS40-045 を SD39-011 に《煌臨》",
    )
    assert(s.pendingChoice === null, "合体条件を満たさないため確認は出ない（Q1118）")
    assert((balmung.braveRefs?.length ?? 0) === 0, "合体していない")
    assert(balmung.kourinOrigins?.includes(BALMUNG) === true, "煌臨元として残る")
}

console.log("=== 4. SD39-011【装填】アタック中のブレイヴへ《煌臨》→アタック継続（Q16873）＆《煌臨》持ち合体中ブロック不可 ===")
{
    const s = game("p1908-souten-attack", false)
    const balmung = putSpirit(s, "p1", BALMUNG, 2)
    const oppBlocker = putSpirit(s, "p2", GATLING, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SEVEN_SWORD]

    assert(handleAction(s, "p1", { type: "attack", instanceId: balmung.instanceId }) === null, "SD39-011 がスピリット状態でアタック")
    assert(balmung.isRested === true, "アタック宣言で疲労した")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1 p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: balmung.instanceId }) === null,
        "アタック中の SD39-011 に BS40-009 を《煌臨》",
    )
    assert(s.battle?.attackerInstanceId === balmung.instanceId, "アタック中の状態を引き継ぐ（Q16873）")
    assert(balmung.isRested === true, "疲労状態を引き継ぐ")
    assert((balmung.braveRefs?.length ?? 0) === 1, "【装填】で合体した")

    // フラッシュを通過してブロックステップへ → 《煌臨》持ちスピリットと合体中なのでブロック不可（SD39-011-e4）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(
        handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) !== null,
        "《煌臨》を持つ BS40-009 との合体中はブロックされない（SD39-011-e4）",
    )
}
{
    // 《煌臨》を持たないスピリットと合体中ならブロック可能（SD39-011-e4 非発揮）
    const s = game("p1908-souten-blockable", false)
    const host = putSpirit(s, "p1", SIEGFRIED, 1) // 《煌臨》なし・コスト6
    const balmung = createInstance(BALMUNG, s.turn, 0)
    attachBrave(s, "p1", host, balmung)
    const oppBlocker = putSpirit(s, "p2", GATLING, 1)

    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ジークフリード＋SD39-011 でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(
        handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null,
        "《煌臨》を持たないスピリットとの合体中は通常どおりブロックできる",
    )
}

console.log("=== 5. SD39-011-e1：「ジーク」スピリットの合体数に数えない・非「ジーク」不可・異魔神とは不可（Q21637） ===")
{
    const s = game("p1908-sieg-extra", false)
    s.phase = "main"
    const sieg = putSpirit(s, "p1", SIEGFRIED, 1)
    const normalBrave = createInstance(FLUGEL, s.turn, 0)
    attachBrave(s, "p1", sieg, normalBrave)
    const balmung = putSpirit(s, "p1", BALMUNG, 1)

    // ジークフリード（通常ブレイヴ1つ合体済み）に SD39-011 を追加合体できる
    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: balmung.instanceId, hostInstanceId: sieg.instanceId }) === null,
        "「ジーク」スピリットに通常ブレイヴ＋SD39-011 の2つを合体できる",
    )
    assert((sieg.braveRefs?.length ?? 0) === 2, `合体ブレイヴが2つになった (got ${sieg.braveRefs?.length})`)
}
{
    // 非「ジーク」スピリット（通常ブレイヴ1つ合体済み）には SD39-011 を追加合体できない
    const s = game("p1908-nonsieg-extra", false)
    s.phase = "main"
    const nonSieg = putSpirit(s, "p1", SEVEN_SWORD, 1) // コスト7・名前に「ジーク」なし
    const normalBrave = createInstance(FLUGEL, s.turn, 0)
    attachBrave(s, "p1", nonSieg, normalBrave)
    const balmung = putSpirit(s, "p1", BALMUNG, 1)

    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: balmung.instanceId, hostInstanceId: nonSieg.instanceId }) !== null,
        "名前に「ジーク」を含まないスピリットには2つ目として合体できない",
    )
}
{
    // 異魔神ブレイヴ合体済みの「ジーク」には SD39-011 を合体できない（Q21637）
    const s = game("p1908-sieg-imajin", false)
    s.phase = "main"
    const sieg = putSpirit(s, "p1", SIEGFRIED, 1)
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", sieg, imajin, { slot: "left" })
    const balmung = putSpirit(s, "p1", BALMUNG, 1)

    assert(
        handleAction(s, "p1", { type: "combineBrave", braveInstanceId: balmung.instanceId, hostInstanceId: sieg.instanceId }) !== null,
        "異魔神ブレイヴと合体している「ジーク」には SD39-011 を合体できない（Q21637）",
    )
}

console.log("=== 6. SD39-010-e1：デッキから破棄されたとき無償召喚（スピリット召喚／対話で直接合体）／オープン後の破棄は不可 ===")
{
    // 6a: デッキ破棄で無償召喚（非対話）
    const s = game("p1908-010-mill", false)
    s.players.p1.deck = [FLUGEL, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "discard", side: "opponent", from: "deck", count: 1 })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === FLUGEL),
        "デッキ破棄で SD39-010 がコストを支払わずに召喚された",
    )
}
{
    // 6b: 対話モードでデッキ破棄 → 召喚する → 場のスピリットにダイレクトブレイヴ合体
    const s = game("p1908-010-mill-brave", true)
    const host = putSpirit(s, "p1", GATLING, 1) // コスト3（合体条件を満たす）
    s.players.p1.deck = [FLUGEL, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "discard", side: "opponent", from: "deck", count: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.options?.includes("召喚する") === true, "無償召喚の確認が出た")
    assert(
        handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null,
        "召喚するを選択",
    )
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(host.instanceId), "合体先選択が出た")
    assert(
        handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null,
        "ガトリングスタンドに直接合体を選択",
    )
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358）
    assert((host.braveRefs?.length ?? 0) === 1, "デッキ破棄からダイレクトブレイヴで合体した")
}
{
    // 6c: オープンして残りを破棄はデッキ破棄ではないため召喚できない
    const s = game("p1908-010-reveal-discard", false)
    s.players.p1.deck = [FLUGEL, VANILLA, VANILLA]
    resolveAction(s, "p1", null, {
        type: "reveal",
        count: 1,
        pick: { cardType: "magic" },
        rest: "trash",
    })
    assert(
        s.players.p1.field.spirits.every((sp) => sp.cardId !== FLUGEL),
        "オープンして破棄されたときは SD39-010 は召喚されない",
    )
    assert(s.players.p1.trashCards.includes(FLUGEL), "トラッシュに置かれたまま")
}

console.log("=== 7. SD39-010-e2・e3：合体時相手アタックステップ BP+5000／「シープ」合体時のみ相手の効果を受けない ===")
{
    const s = game("p1908-010-sheep", false)
    const sheep = putSpirit(s, "p1", SHEEP_F, 1) // Lv1 BP9000
    const flugel1 = createInstance(FLUGEL, s.turn, 0) // 合体 BP+3000
    attachBrave(s, "p1", sheep, flugel1)

    const nonSheep = putSpirit(s, "p1", GATLING, 1) // Lv1 BP3000
    const flugel2 = createInstance(FLUGEL, s.turn, 0)
    attachBrave(s, "p1", nonSheep, flugel2)

    // 自分のアタックステップ：+5000 なし・耐性なし
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(effectiveBp(s, "p1", sheep) === 12000, `自分アタック時 シープ BP=9000+3000 (got ${effectiveBp(s, "p1", sheep)})`)
    assert(effectiveBp(s, "p1", nonSheep) === 6000, `自分アタック時 非シープ BP=3000+3000 (got ${effectiveBp(s, "p1", nonSheep)})`)

    // 相手のアタックステップ：両方 BP+5000、シープのみ相手の効果を受けない
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(effectiveBp(s, "p1", sheep) === 17000, `相手アタック時 シープ BP=9000+3000+5000 (got ${effectiveBp(s, "p1", sheep)})`)
    assert(effectiveBp(s, "p1", nonSheep) === 11000, `相手アタック時 非シープ BP=3000+3000+5000 (got ${effectiveBp(s, "p1", nonSheep)})`)

    // 相手のスピリットの破壊効果（2体まで破壊）を撃つ → シープは耐性で残り、非シープは破壊される
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 2 })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === sheep.instanceId),
        "「シープ」合体中は相手のアタックステップに相手の効果を受けない（SD39-010-e3）",
    )
    assert(
        s.players.p1.field.spirits.every((sp) => sp.instanceId !== nonSheep.instanceId),
        "「シープ」を含まないスピリットは耐性を得ず破壊された",
    )
}

console.log("=== 8. BS41-RV007-e1：虚神の《煌臨》条件を《コスト3以上＆Lv1以上》に書き換え・元条件も有効・非虚神は対象外 ===")
{
    // 8a: BS41-RV007 あり → 虚神 BS41-RV008（元条件：コスト6以上＆Lv3）がコスト3・Lv1に《煌臨》できる
    const s = game("p1908-rv007-replace", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VALGRIND, 1) // Lv1
    const targetCost3 = putSpirit(s, "p1", GATLING, 1) // コスト3・Lv1
    const targetCost2 = putSpirit(s, "p1", COST2_SPIRIT, 1) // コスト2・Lv1（書き換え後も不可）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [VOLS]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: targetCost2.instanceId }) !== null,
        "コスト2には書き換え後も《煌臨》できない",
    )
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: targetCost3.instanceId }) === null,
        "BS41-RV007 により虚神 BS41-RV008 がコスト3・Lv1 に《煌臨》できた",
    )
    assert(targetCost3.cardId === VOLS, "BS41-RV008 が重なった")
}
{
    // 8b: 元の条件（コスト6以上＆Lv3）もそのまま使える
    const s = game("p1908-rv007-orig", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VALGRIND, 1)
    const lv3Host = putSpirit(s, "p1", SIEGFRIED, 5) // コスト6・Lv3（5コア）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [VOLS]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lv3Host.instanceId }) === null,
        "元の条件（コスト6以上＆Lv3）でも《煌臨》できる",
    )
}
{
    // 8c: 虚神以外は元の条件のまま（BS40-009 はコスト4以上なのでコスト3に重ねられない）
    const s = game("p1908-rv007-nonkyoshin", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VALGRIND, 1)
    const targetCost3 = putSpirit(s, "p1", GATLING, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [SEVEN_SWORD] // 非虚神・コスト4以上

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: targetCost3.instanceId }) !== null,
        "虚神以外の BS40-009 はコスト3・Lv1 には《煌臨》できない",
    )
}
{
    // 8d: BS41-RV007 が場にいないときは虚神 BS41-RV008 もコスト3・Lv1 に重ねられない
    const s = game("p1908-rv007-absent", false)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const targetCost3 = putSpirit(s, "p1", GATLING, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [VOLS]

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: targetCost3.instanceId }) !== null,
        "BS41-RV007 不在ならコスト3・Lv1 に《煌臨》できない",
    )
}

console.log("=== 9. BS41-RV007-e2・e3：召喚時相手スピリット1体バウンス／Lv2で虚神すべて最高Lv扱い ===")
{
    const s = game("p1908-rv007-e2-e3", false)
    s.phase = "main"
    const oppSp = putSpirit(s, "p2", GATLING, 1)
    const kyoshin = putSpirit(s, "p1", VOLS, 1) // 1コア（素のLv1・最高Lv3）
    assert(currentLevel(kyoshin).level === 1, "素の BS41-RV008 は Lv1")

    s.players.p1.hand = [VALGRIND]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS41-RV007 を召喚")
    assert(
        s.players.p2.field.spirits.every((sp) => sp.instanceId !== oppSp.instanceId),
        "BS41-RV007-e2 の召喚時効果で相手のスピリットを手札に戻した",
    )
    assert(s.players.p2.hand.includes(GATLING), "相手の手札に戻った")

    const valgrind = s.players.p1.field.spirits.find((sp) => sp.cardId === VALGRIND)!
    assert(currentLevel(valgrind).level === 1, "召喚直後は Lv1")
    assert(currentLevel(kyoshin).level === 1, "BS41-RV007 が Lv1 のあいだは虚神も Lv1 のまま")

    // BS41-RV007 を Lv2（2コア）に上げると虚神が最高Lv（Lv3）扱いになる
    valgrind.cores = 2
    refreshLevelAsOverrides(s)
    assert(currentLevel(valgrind).level === 2, "BS41-RV007 が Lv2")
    assert(currentLevel(kyoshin).level === 3, `BS41-RV007-e3 により虚神が最高Lv3扱い (got ${currentLevel(kyoshin).level})`)
}

console.log("✅ part1908 すべて通過")
