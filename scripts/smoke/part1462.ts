// smoke パート1462（BS34 u20：N9 相手の破棄済みバースト発動＋BS34-054・082・083・CP06）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const IKKAKU = "BS34-054" // 海龍武将イッカク（青・スピリット・コスト4）
const KAIDAN = "BS34-082" // 海断一刀斬（青・マジック・コスト4）
const OCEAN = "BS34-083" // オーシャンコール（青・マジック・コスト6）
const UNATO = "BS34-CP06" // 深海の起導士ウナト（青・スピリット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BENKEI = "BS14-030" // グラント・ベンケイ（緑・スピリット・バースト＋returnSelfToHandAfter）
const GROUND = "BS28-072" // グラウンドブレイク（赤・マジック・破棄時発動＋thenPay:flash）
const RED_SBURST = "BS32-007" // 赤・スピリット・Sバースト（BP5000以下破壊＋summon{from:burst}）
const BLUE_SBURST = "BS32-054" // 鉄拳明王（青・スピリット・Sバースト）
const TAMAMO = "BSC17-011" // アルティメット・タマモノイン（黄・アルティメット・unblockableBy）
const LOWEN = "BS25-063" // アルティメット・レーヴェン（青・アルティメット・獣頭）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(IKKAKU).name === "海龍武将イッカク" && getCard(IKKAKU).cost === 4, "BS34-054 確認")
    assert(getCard(KAIDAN).name === "海断一刀斬" && getCard(KAIDAN).cost === 4, "BS34-082 確認")
    assert(getCard(OCEAN).name === "オーシャンコール" && getCard(OCEAN).cost === 6, "BS34-083 確認")
    assert(getCard(UNATO).name === "深海の起導士ウナト" && getCard(UNATO).cost === 5, "BS34-CP06 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA 確認")
    assert(getCard(BENKEI).name === "グラント・ベンケイ" && getCard(BENKEI).type === "spirit", "BENKEI 確認")
    assert(getCard(GROUND).name === "グラウンドブレイク" && getCard(GROUND).type === "magic", "GROUND 確認")
    assert(getCard(RED_SBURST).colors.includes("red") && getCard(RED_SBURST).type === "spirit", "RED_SBURST 確認")
    assert(getCard(BLUE_SBURST).name === "鉄拳明王" && getCard(BLUE_SBURST).colors.includes("blue"), "BLUE_SBURST 確認")
    assert(getCard(TAMAMO).name === "アルティメット・タマモノイン" && getCard(TAMAMO).type === "ultimate", "TAMAMO 確認")
    assert(getCard(LOWEN).name === "アルティメット・レーヴェン" && getCard(LOWEN).family.includes("獣頭"), "LOWEN 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N9 動く：BS34-054 Lv3 が破棄した相手のスピリットバーストを発動し、召喚・手札戻しせず相手トラッシュに残る ===")
{
    // 1a: summon{from:"burst"} を持つスピリットバースト（BS32-007）
    const s = game("n9-spirit-summon")
    const ikkaku = putSpirit(s, "p1", IKKAKU, 4) // Lv3
    // 054-1 はコスト4以下を破壊する。コスト6のスピリット（BP5000）を相手に置き、054-1 の対象外かつ BS32-007 の BP5000 以下破壊対象にする
    putSpirit(s, "p2", RED_SBURST, 1) // コスト6・BP5000
    s.players.p2.burst = RED_SBURST
    s.players.p2.burstSet = true
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: ikkaku.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(s.players.p2.burst === null, "054-2 で相手バーストが破棄される")
    assert(s.players.p2.field.spirits.length === 0, "054-3 で奪った BS32-007 のバースト効果により相手の BP5000 が破壊される")
    assert(s.players.p1.field.spirits.length === 1, "自己召喚（summon{from:burst}）は抑止され p1 の場に出ない（Q5717）")
    assert(s.players.p2.trashCards.filter((id) => id === RED_SBURST).length === 2, "破棄されたバースト札は相手のトラッシュに残る（破壊された場個体と合わせて2枚）")
    assert(!s.players.p1.trashCards.includes(RED_SBURST), "発動者 p1 のトラッシュへは移らない")

    // 1b: returnSelfToHandAfter を持つバースト（BS14-030 グラント・ベンケイ）
    const s2 = game("n9-return-hand")
    const ikkaku2 = putSpirit(s2, "p1", IKKAKU, 4)
    s2.players.p2.hand = [VANILLA, VANILLA]
    s2.players.p2.burst = BENKEI
    s2.players.p2.burstSet = true
    s2.phase = "attack"
    const err2 = handleAction(s2, "p1", { type: "attack", instanceId: ikkaku2.instanceId })
    assert(err2 === null, `アタック2成功: ${err2}`)
    assert(s2.players.p2.hand.length === 1, "054-3 で奪ったグラント・ベンケイの効果で相手の手札が1枚破棄される")
    assert(s2.players.p2.trashCards.includes(BENKEI), "returnSelfToHandAfter が抑止され相手トラッシュに残る（Q5714）")
    assert(!s2.players.p1.hand.includes(BENKEI) && !s2.players.p2.hand.includes(BENKEI), "どちらの手札にも戻らない")
}

console.log("=== 2. N9 動く・動かない：BS28-072 同時宣言（ブロック側先発 Q5715）とマジック thenPay 抑止（Q5716） ===")
{
    const s = game("n9-groundbreak")
    const ikkaku = putSpirit(s, "p1", IKKAKU, 4) // Lv3・BP8000（グラウンドブレイクのBP5000破壊は免れる）
    putSpirit(s, "p1", VANILLA, 1) // BP1000（相手のグラウンドブレイクで破壊される）
    putSpirit(s, "p2", RED_SBURST, 1) // コスト6・BP5000（054-1 はコスト4以下なので残る→自分のグラウンドブレイクで破壊される）
    s.players.p2.burst = GROUND
    s.players.p2.burstSet = true
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: ikkaku.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(s.players.p1.field.spirits.length === 1, "ブロック側 p2 のグラウンドブレイクで p1 のバニラが破壊された")
    assert(s.players.p2.field.spirits.length === 0, "アタック側 p1 の奪取グラウンドブレイクで p2 の BP5000 が破壊された")
    const p2Idx = s.log.findIndex((l) => l.includes("ユウキはバースト（グラウンドブレイク）を発動した"))
    const p1Idx = s.log.findIndex((l) => l.includes("アキラはバースト（グラウンドブレイク）を発動した"))
    assert(p2Idx >= 0 && p1Idx > p2Idx, "同時宣言時はブロック側（p2）が先に発動する（Q5715）")
    const p1Flash = s.log.some((l) => l.includes("アキラ") && l.includes("グラウンドブレイク") && l.includes("フラッシュ"))
    assert(!p1Flash, "054-3 で発動したマジックバーストはフラッシュ効果（thenPay）を発揮しない（Q5716）")
    assert(s.players.p2.trashCards.includes(GROUND) && !s.players.p1.trashCards.includes(GROUND), "カードは相手トラッシュに残る")
}

console.log("=== 3. N9 動かない：Lv2 では 054-3 不発・相手バーストなしでも不発 ===")
{
    const s = game("n9-lv2")
    const ikkaku = putSpirit(s, "p1", IKKAKU, 3) // Lv2（054-2 は動くが 054-3 は Lv3 のみ）
    s.players.p2.hand = [VANILLA]
    s.players.p2.burst = BENKEI
    s.players.p2.burstSet = true
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: ikkaku.instanceId })
    assert(err === null, `Lv2アタック成功: ${err}`)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BENKEI), "Lv2 で 054-2 は破棄する")
    assert(s.players.p2.hand.length === 1, "Lv2 なので 054-3 は発揮せず相手の手札は減らない")
}

console.log("=== 4. BS34-082 海断一刀斬（動く／動かない） ===")
{
    const s = game("kaidan-ok")
    putUltimate(s, "p1", LOWEN, 1) // 獣頭の自分のアルティメット
    const tamamo = putUltimate(s, "p2", TAMAMO, 1) // 自分のアタックステップ中「ブロックされない」効果を持つ相手アルティメット
    putSpirit(s, "p2", VANILLA, 1) // コスト1（最低コスト）
    putSpirit(s, "p2", RED_SBURST, 1) // コスト6
    s.players.p1.hand = [KAIDAN]
    s.turnPlayer = "p2"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const atkErr = handleAction(s, "p2", { type: "attack", instanceId: tamamo.instanceId })
    assert(atkErr === null, `タマモノインのアタック成功: ${atkErr}`)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `海断一刀斬使用成功: ${err}`)
    assert(s.players.p2.field.ultimates.length === 0, "前半でブロックされない相手アルティメットを破壊")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === RED_SBURST, "獣頭アルティメットがいるので後半で最低コストの相手スピリットを破壊")

    const s2 = game("kaidan-no-juto")
    putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [KAIDAN]
    s2.phase = "main"
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `獣頭なしで使用: ${err2}`)
    assert(s2.players.p2.field.spirits.length === 1, "獣頭がいないため後半は不発")
}

console.log("=== 5. BS34-083 オーシャンコール（動く／動かない） ===")
{
    const s = game("ocean-ok-hand")
    s.players.p1.hand = [OCEAN, VANILLA, VANILLA, VANILLA]
    s.phase = "main"
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `オーシャンコール メイン（手札）成功: ${err}`)
    assert(s.players.p1.field.spirits.length === 3, "手札のバニラ3体を召喚")

    const sTrash = game("ocean-ok-trash")
    sTrash.players.p1.hand = [OCEAN]
    sTrash.players.p1.trashCards = [VANILLA, VANILLA]
    sTrash.phase = "main"
    const errT = handleAction(sTrash, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(errT === null, `オーシャンコール メイン（トラッシュ）成功: ${errT}`)
    assert(sTrash.players.p1.field.spirits.length === 2, "トラッシュのバニラ2体を召喚")

    const s2 = game("ocean-no-cand")
    s2.players.p1.hand = [OCEAN, IKKAKU]
    s2.players.p1.trashCards = [RED_SBURST]
    s2.phase = "main"
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err2 === null && s2.players.p1.field.spirits.length === 0, "効果記述ありスピリットは召喚されない")

    const s3 = game("ocean-flash")
    const van = putSpirit(s3, "p1", VANILLA, 1)
    const eff = putSpirit(s3, "p1", IKKAKU, 1)
    const baseVan = effectiveBp(s3, "p1", van)
    const baseEff = effectiveBp(s3, "p1", eff)
    s3.players.p1.hand = [OCEAN]
    s3.phase = "main"
    const err3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err3 === null, `オーシャンコール フラッシュ成功: ${err3}`)
    assert(effectiveBp(s3, "p1", van) === baseVan + 10000, "バニラは BP+10000")
    assert(effectiveBp(s3, "p1", eff) === baseEff, "効果記述ありは BP 変化なし")
}

console.log("=== 6. BS34-CP06 深海の起導士ウナト（動く／動かない） ===")
{
    const s = game("unato-ok")
    s.players.p1.hand = [UNATO]
    s.players.p1.burst = BLUE_SBURST
    s.players.p1.burstSet = true
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "main"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア込み召喚成功: ${err}`)
    assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((sp) => sp.cardId === BLUE_SBURST), "青Sバーストが発動する")
    assert(s.players.p1.hand.length === 1, "バースト発動後に1枚ドローする")

    const s2 = game("unato-no-soul")
    s2.players.p1.hand = [UNATO]
    s2.players.p1.burst = BLUE_SBURST
    s2.players.p1.burstSet = true
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.phase = "main"
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 === null, `維持コアのみ召喚成功: ${err2}`)
    assert(s2.players.p1.burst === BLUE_SBURST && s2.players.p1.hand.length === 0, "召喚コストにソウルコアを使っていないので起導しない")

    const s3 = game("unato-battle-set")
    const u = putSpirit(s3, "p1", UNATO, 2) // Lv2
    s3.players.p1.burstSetThisTurn = true
    s3.players.p1.hand = [BLUE_SBURST]
    s3.phase = "attack"
    const err3 = handleAction(s3, "p1", { type: "attack", instanceId: u.instanceId })
    assert(err3 === null, `バトル時セット成功: ${err3}`)
    assert(s3.players.p1.burst === BLUE_SBURST, "このターン既にセット済みでもバトル時効果でセットできる（Q5768）")
}

console.log("すべてのチェックに合格しました 🎉（part1462）")
