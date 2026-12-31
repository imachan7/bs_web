// smoke パート2389（転醒編 SD5558-u05：SD55-003・SD55-008・SD57-RV004、F5558-1・F5558-2・F5558-12）
import {
    assert,
    createGame,
    effectiveBp,
    effectiveCost,
    endTurn,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { countSymbols, instColors } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"

const SD55_003 = "SD55-003" // 道化竜ドヴェルグドラゴン（赤・スピリット・コスト3・道化）
const SD55_008 = "SD55-008" // 道化竜ギンガードラゴン（赤・スピリット・コスト6・道化）
const SD57_RV004 = "SD57-RV004" // 天魔王降臨（紫・マジック・コスト5）

const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神・神シンボル＋赤としても扱う）
const ALEX_GW = "SD58-CP01" // プロデューサーアレックス（黄・創界神・黄シンボル）
const PENTAGON = "BS14-082" // 五角形の砦（白・ネクサス・手札は相手の効果を受けない）
const GOD_ZEX_8 = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・コスト8）
const GOD_ZEX_12 = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-（6色・コスト12）
const DAIROKUTEN = "LM18-09" // 大六天魔王（6色・創界神ネクサス）

const RED_SP = "BS01-002" // ロクケラトプス（赤・コスト1）
const PURPLE_SP = "BS01-029" // リブ・リーパー（紫・コスト2）
const GREEN_SP = "BS01-052" // ペリリィフ（緑・コスト2）
const WHITE_SP = "BS01-079" // レインボウパピヨン（白・コスト2）
const YELLOW_SP = "BS02-050" // コリスタル（黄・コスト0）
const BLUE_SP = "BS03-075" // 犬人マードック（青・コスト2）
const BURST_FIRE = "BS01-119" // バーストファイア（赤・マジック・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SD55_003).name === "道化竜ドヴェルグドラゴン" && getCard(SD55_003).cost === 3, "SD55-003")
    assert(getCard(SD55_008).name === "道化竜ギンガードラゴン" && getCard(SD55_008).cost === 6, "SD55-008")
    assert(getCard(SD57_RV004).name === "天魔王降臨" && getCard(SD57_RV004).type === "magic", "SD57-RV004")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(APOLLON).nexusKind === "grandwalker", "APOLLON")
    assert(getCard(ALEX_GW).name === "プロデューサーアレックス" && getCard(ALEX_GW).nexusKind === "grandwalker", "ALEX_GW")
    assert(getCard(PENTAGON).name === "五角形の砦", "PENTAGON")
    assert(getCard(GOD_ZEX_8).name === "天魔王ゴッド・ゼクス" && getCard(GOD_ZEX_8).cost === 8, "GOD_ZEX_8")
    assert(getCard(GOD_ZEX_12).name === "天魔王ゴッド・ゼクス -終ノ型-" && getCard(GOD_ZEX_12).cost === 12, "GOD_ZEX_12")
    assert(getCard(DAIROKUTEN).name === "大六天魔王" && getCard(DAIROKUTEN).nexusKind === "grandwalker", "DAIROKUTEN")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SP)
    return s
}

function isModeChoice(s: GameState): boolean {
    return s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("どちらの効果にしますか")
}

console.log("=== 1. SD55-003 F5558-1（Q17223・Q17224・Q28715）：メインステップ中の創界神シンボル固定とアタックステップ解除 ===")
{
    const s = game("sd55-003-f1")
    putOnField(s, "p1", SD55_003, 1)
    putOnField(s, "p1", ALEX_GW, 0) // 元々黄シンボルの創界神（Q17224）
    putOnField(s, "p2", APOLLON, 0) // 神シンボル＋赤としても扱う創界神（Q17223）
    refreshLevelAsOverrides(s)

    assert(s.phase === "main", "メインステップ開始")
    // Q17224：元々のシンボルが黄の創界神も無色の神シンボルになる
    assert(countSymbols(s.players.p1, ["yellow"]) === 0, "Q17224: メイン中は自分の創界神の黄シンボルが消える")
    assert(countSymbols(s.players.p1, ["god"]) === 1, "Q17224: メイン中は自分の創界神が神シンボルになる")
    // Q17223：相手の「赤としても扱う」も効かず無色の神シンボルに固定
    assert(countSymbols(s.players.p2, ["red"]) === 0, "Q17223: メイン中は相手の創界神の「赤としても扱う」が効かない")
    assert(countSymbols(s.players.p2, ["god"]) === 1, "Q17223: メイン中は相手の創界神が神シンボルになる")
    // Q28715：SD55-008（コスト6・軽減赤3/青1/神1）の軽減で、アポローンは赤軽減に使えず神軽減1だけ効く（6-1=5）
    assert(effectiveCost(s, "p2", getCard(SD55_008), true) === 5, "Q28715: 相手の創界神は赤軽減にならず神軽減1だけ効く")

    // 動かない：アタックステップに入ると元のシンボルに戻る
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップへ移行")
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "アタックステップでは自分の創界神が黄シンボルに戻る")
    assert(countSymbols(s.players.p2, ["red"]) === 1, "アタックステップでは相手の創界神が赤シンボルとしても扱える")
}

console.log("=== 2. SD55-003 Lv1（道化・コスト3はアタック不可＆相手効果耐性）／Lv2（道化BP+3000） ===")
{
    const s = game("sd55-003-lv12")
    const d1 = putOnField(s, "p1", SD55_003, 1) // Lv1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", d1) === 2000, "Lv1ではBP+3000されない")

    // Lv1：アタックできない
    handleAction(s, "p1", { type: "nextPhase" })
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: d1.instanceId })
    assert(atkErr !== null, "Lv1の道化コスト3はアタックできない")

    // Lv1：相手の効果を受けない（バーストファイア BP3000以下破壊）
    s.players.p2.hand = [BURST_FIRE]
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === d1.instanceId), "破壊前にドヴェルグドラゴンがいる")
    endTurn(s) // p2 のターンへ
    assert(s.turnPlayer === "p2" && s.phase === "main", "p2メインステップ")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がバーストファイアを使用")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === d1.instanceId), "Lv1の道化コスト3は相手の効果で破壊されない")

    // Lv2：BP+3000され、アタックもできる
    endTurn(s) // p1のターンへ戻る
    d1.cores = 2
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", d1) === 6000, "Lv2ではBP3000+3000=6000")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: d1.instanceId }) === null, "Lv2ではアタックできる")
}

console.log("=== 3. SD55-008 F5558-2（Q17226）：アタック時ターン中、相手の手札マジック使用にライフ→トラッシュ1個 ===")
{
    const s = game("sd55-008-f2-magic")
    const gin = putOnField(s, "p1", SD55_008, 1) // Lv1
    s.players.p2.hand = [BURST_FIRE]
    s.players.p2.life = 5
    const trashBefore = s.players.p2.trashCores

    // p1がSD55-008でアタック → 008-1 発揮
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: gin.instanceId }) === null, "SD55-008アタック")

    // フラッシュタイミングで相手が手札のマジックを使用 → ライフ1個がトラッシュへ
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が手札のマジックを使用")
    assert(s.players.p2.life === 4, "手札のマジック使用で相手ライフが5→4になる")
    assert(s.players.p2.trashCores >= trashBefore + 1, "ライフのコア1個がトラッシュに置かれる")
}

console.log("=== 4. SD55-008 F5558-2：手札召喚のライフ支払い・手札免疫（Q17226）と手元非免除・次ターン解除 ===")
{
    const s = game("sd55-008-f2-hand-tegamoto")
    const gin = putOnField(s, "p1", SD55_008, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: gin.instanceId }) === null, "SD55-008アタックで期間税を付与")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // 同ターン中の召喚を検証するため、ターン数を変えずにp2のメインステップ状態にする
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [RED_SP, WHITE_SP]
    s.players.p2.tegamoto = [YELLOW_SP]
    s.players.p2.life = 3
    const trash0 = s.players.p2.trashCores

    // 動く：手札のスピリットを召喚するとライフ3→2、トラッシュ+1
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "ライフがあるときは手札のスピリットを召喚できる")
    assert(s.players.p2.life === 2, "手札召喚でライフが3→2に減る")
    assert(s.players.p2.trashCores > trash0, "手札召喚でライフのコアがトラッシュに置かれる")

    // 動かない（Q17226）：手札免疫（五角形の砦）があれば手札からはライフを置かずに召喚できるが、手元からはライフを置く必要がある
    putOnField(s, "p2", PENTAGON, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "Q17226: 手札免疫があれば手札のスピリットを召喚できる")
    assert(s.players.p2.life === 2, "Q17226: 手札免疫の発揮中は手札召喚でライフが減らない")

    // 手元からは手札免疫で免除されずライフ2→1になる
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, fromTegamoto: true }) === null, "手元からスピリットを召喚できる")
    assert(s.players.p2.life === 1, "手元からの使用は手札免疫で免除されずライフが2→1に減る")

    // 動かない（次ターン）：次のターンになれば期間税は消える
    endTurn(s) // p1のターン
    endTurn(s) // p2の次のターン
    s.players.p2.field.nexuses = [] // 五角形の砦を外して確認
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [RED_SP]
    s.players.p2.life = 2
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "次ターンに手札召喚")
    assert(s.players.p2.life === 2, "次のターン以降は期間税が消えてライフが減らない")
}

{
    // 4b. 動く（払えない）：ライフが0なら handUsageOptions でも handleAction でも使用不可
    const s = game("sd55-008-f2-nolife")
    const gin = putOnField(s, "p1", SD55_008, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: gin.instanceId }) === null, "アタックで期間税付与")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [WHITE_SP]
    s.players.p2.life = 0
    const optsNoLife = handUsageOptions(s, "p2", 0)
    assert(optsNoLife.every((o) => !o.usable && !o.usableField), "ライフ0ではhandUsageOptionsで手札カードが使用不可")
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0 })
    assert(err !== null && err.includes("ライフのコア"), "ライフ0では手札カードの召喚がライフ不足で拒否される")
}

console.log("=== 5. SD55-008 Lv2-3：アタック中BP+2000/体（動的再計算）＆バトル終了時相手ライフ1→リザーブ ===")
{
    const s = game("sd55-008-e2e3")
    const gin = putOnField(s, "p1", SD55_008, 3) // Lv2（素BP7000）
    putOnField(s, "p1", RED_SP, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", gin) === 7000, "アタック前はBP7000のまま")

    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: gin.instanceId }) === null, "Lv2でアタック")
    // 自分のスピリット2体 → 7000 + 2000*2 = 11000
    assert(effectiveBp(s, "p1", gin) === 11000, "アタック中は自分スピリット2体でBP11000")
    // 味方が1体増えると13000に数え直す
    putOnField(s, "p1", PURPLE_SP, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", gin) === 13000, "味方スピリットが3体に増えるとBP13000に再計算される")

    // バトル終了前には008-2のライフ減少はまだ起きない
    assert(s.players.p2.life === 5, "バトル終了前にはライフは減っていない")
    const oppResBefore = s.players.p2.reserve
    const blocker = putOnField(s, "p2", RED_SP, 1)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    // ブロックしてバトル解決（ブロッカー破壊の1コア＋バトル終了時の008-2ライフ減少1コア＝計+2コアが相手リザーブへ）
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "相手スピリットでブロック")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.life === 4, "バトル終了時に相手ライフが5→4に減る")
    assert(s.players.p2.reserve === oppResBefore + 2, "破壊されたブロッカーの1コア＋減ったライフ1個が相手リザーブに置かれる")
}

console.log("=== 6. SD57-RV004 F5558-12（Q26673・Q26674）：6色1つずつ割り当てとモード選択 ===")
{
    // 6a. 動かない（Q26673）：6色スピリット1体＋6色ネクサス1つだけではモード②を選べず、モード①（コスト10以下1体）のみ
    const s = game("rv004-q26673", true)
    putOnField(s, "p1", GOD_ZEX_8, 1) // 6色スピリット1体
    putOnField(s, "p1", DAIROKUTEN, 0) // 6色創界神ネクサス1つ
    s.players.p1.trashCards = [GOD_ZEX_8, GOD_ZEX_12]
    s.players.p1.hand = [SD57_RV004]
    refreshLevelAsOverrides(s)

    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q26673: 天魔王降臨を使用")
    // モード②の条件を満たさないため2択にならず、モード①が自動選択されてコスト10以下のGOD_ZEX_8のコア数選択に入る
    assert(!isModeChoice(s), "Q26673: 6色スピリット1体＋6色ネクサス1つではモード②が選択肢に出ない")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("天魔王ゴッド・ゼクス"), "Q26673: モード①でコスト10以下のゴッド・ゼクスが召喚される")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コア1個で召喚を完了")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === GOD_ZEX_8).length === 2, "Q26673: モード①でコスト8のゴッド・ゼクスが召喚された")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GOD_ZEX_12), "Q26673: コスト12の終ノ型は召喚されない")
}

{
    // 6b. 動かない（Q26674）：「緑としても扱う」青のスピリット1体を2色分には数えない（計5体では不可）
    const s = game("rv004-q26674-ng", true)
    putOnField(s, "p1", RED_SP, 1)
    putOnField(s, "p1", PURPLE_SP, 1)
    putOnField(s, "p1", WHITE_SP, 1)
    putOnField(s, "p1", YELLOW_SP, 1)
    const blueAlsoGreen = putOnField(s, "p1", BLUE_SP, 1)
    s.timedEffects.push({ target: { kind: "instance", instanceId: blueAlsoGreen.instanceId }, content: [{ type: "color", color: "green" }], until: "turn", ownerPid: "p1" })
    s.players.p1.trashCards = [GOD_ZEX_8, GOD_ZEX_12]
    s.players.p1.hand = [SD57_RV004]
    refreshLevelAsOverrides(s)
    assert(instColors(blueAlsoGreen).includes("blue") && instColors(blueAlsoGreen).includes("green"), "Q26674-NG: 青のスピリットが緑としても扱われている")

    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q26674-NG: 天魔王降臨を使用")
    assert(!isModeChoice(s), "Q26674: 「緑としても扱う」青1体を含む5体ではモード②を選べない")
}

{
    // 6c. 動く（Q26674＋モード②対話選択）：青もう1体を足して計6体ならモード②を選べ、コスト12含む2体を召喚できる
    const s = game("rv004-q26674-ok", true)
    putOnField(s, "p1", RED_SP, 1)
    putOnField(s, "p1", PURPLE_SP, 1)
    putOnField(s, "p1", WHITE_SP, 1)
    putOnField(s, "p1", YELLOW_SP, 1)
    const blueAlsoGreen = putOnField(s, "p1", BLUE_SP, 1)
    s.timedEffects.push({ target: { kind: "instance", instanceId: blueAlsoGreen.instanceId }, content: [{ type: "color", color: "green" }], until: "turn", ownerPid: "p1" })
    putOnField(s, "p1", BLUE_SP, 1) // 6体目（青＋緑としても扱う青で青・緑を分担）
    s.players.p1.trashCards = [GOD_ZEX_8, GOD_ZEX_12]
    s.players.p1.hand = [SD57_RV004]
    refreshLevelAsOverrides(s)
    assert(instColors(blueAlsoGreen).includes("blue") && instColors(blueAlsoGreen).includes("green"), "Q26674-OK: 青のスピリットが緑としても扱われている")

    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q26674-OK: 天魔王降臨を使用")
    assert(isModeChoice(s) && (s.pendingChoice!.options?.length ?? 0) === 2, "6色1つずつ（合計6体）ならモード①・②の2択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "モード②を選ぶ")
    // 好きなだけ召喚（カード選択→置くコア数選択を繰り返す）
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 10) {
        if (s.pendingChoice.kind === "card") {
            const idx = s.pendingChoice.cardIndices?.[0]
            if (idx === undefined) break
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx }) === null, "トラッシュのゴッド・ゼクスを選択")
        } else if (s.pendingChoice.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "召喚コア数を選択")
        } else {
            break
        }
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GOD_ZEX_8), "モード②でコスト8のゴッド・ゼクスが召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GOD_ZEX_12), "モード②でコスト12の終ノ型も召喚された")
}

{
    // 6d. 動く：スピリットとネクサスの混在（赤/紫/緑/白/黄スピリット5体＋6色創界神ネクサス1つ＝計6つ）でもモード②を選べる
    const s = game("rv004-mix-nexus", true)
    putOnField(s, "p1", RED_SP, 1)
    putOnField(s, "p1", PURPLE_SP, 1)
    putOnField(s, "p1", GREEN_SP, 1)
    putOnField(s, "p1", WHITE_SP, 1)
    putOnField(s, "p1", YELLOW_SP, 1)
    putOnField(s, "p1", DAIROKUTEN, 0) // 6色創界神ネクサスを青枠として割り当て
    s.players.p1.trashCards = [GOD_ZEX_8, GOD_ZEX_12]
    s.players.p1.hand = [SD57_RV004]
    refreshLevelAsOverrides(s)

    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "混在: 天魔王降臨を使用")
    assert(isModeChoice(s) && (s.pendingChoice!.options?.length ?? 0) === 2, "スピリット5体＋創界神ネクサス1つでもモード②を選べる")
}

console.log("すべてのチェックに合格しました 🎉（part2389）")
