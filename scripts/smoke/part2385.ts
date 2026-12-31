// smoke パート2385（転醒編1段目：両面カードの型・読み込み・同名判定・裏面の除外／docs/design/TENSEI.md §2・§4）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    resolveAction,
    runTurnStart,
    validateDeckCards,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, CardDataSource, RebirthDef } from "../../server/src/type"
import { deckCardNameKey, isBackFace } from "../../shared/rules/cardFace"
import { assertValidCardFaces, findFacePairIssues } from "../../data/validateFaces"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const OTHER_VANILLA = "BS01-001" // ゴラドン（赤・コスト0・バニラ）

console.log("=== 前提: 既存カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはロクケラトプス")
    assert(getCard(OTHER_VANILLA).name === "ゴラドン" && getCard(OTHER_VANILLA).type === "spirit", "OTHER_VANILLAはゴラドン")
}

// ---- 1. 型テスト（docs/design/TENSEI.md §4「コンパイラで落ちるもの」6項目＋正常組） ----

const sampleRebirth: RebirthDef = {
    name: "転醒",
    levels: [1, 2],
    countMax: 3,
    when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
    cores: { type: "none" },
    pay: null,
}

const VALID_FRONT = {
    cardId: "TEST-P2385-001",
    name: "テスト転醒竜",
    type: "spirit",
    face: "front",
    backFace: "TEST-P2385-001_B",
    rebirth: [sampleRebirth],
    colors: ["red"],
    cost: 4,
    reduction: ["red", "red"],
    family: ["起幻", "古竜"],
    levels: [
        { level: 1, cores: 1, bp: 4000 },
        { level: 2, cores: 3, bp: 7000 },
    ],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1・Lv2《転醒：自分のカウント3以下》",
    effects: [],
} satisfies CardDataSource

const VALID_BACK = {
    cardId: "TEST-P2385-001_B",
    name: "テスト転醒神龍",
    type: "spirit",
    face: "back",
    frontFace: "TEST-P2385-001",
    countOnFlip: 1,
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["起幻", "古竜"],
    levels: [
        { level: 1, cores: 1, bp: 8000 },
        { level: 2, cores: 3, bp: 12000 },
    ],
    symbol: ["red", "red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
} satisfies CardDataSource

// コンパイル時に落ちるべき6種の書き間違い（実行はしない）
function _typeErrorChecks(): void {
    // (1) 《転醒》にドロー・破壊など別の効果を書く
    const _badExtraAction: RebirthDef = {
        name: "転醒",
        levels: [1],
        countMax: 3,
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        cores: { type: "none" },
        pay: null,
        // @ts-expect-error RebirthDef に効果の欄は存在しない
        action: { type: "draw", count: 1 },
    }

    // (2a) 普通のカードに rebirth を書く
    const _badNormalWithRebirth: CardDataSource = {
        cardId: "TEST-ERR-2A",
        name: "通常カード",
        type: "spirit",
        // @ts-expect-error 普通のカードに rebirth は書けない
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }

    // (2b) 裏に rebirth を書く
    const _badBackWithRebirth: CardDataSource = {
        cardId: "TEST-ERR-2B_B",
        name: "裏面カード",
        type: "spirit",
        face: "back",
        frontFace: "TEST-ERR-2B",
        countOnFlip: 1,
        // @ts-expect-error 裏面に rebirth は書けない
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    }

    // (3a) 表なのに rebirth が無い
    // @ts-expect-error face: "front" には rebirth が必須
    const _badFrontMissingRebirth: CardDataSource = {
        cardId: "TEST-ERR-3A",
        name: "転醒なし表",
        type: "spirit",
        face: "front",
        backFace: "TEST-ERR-3A_B",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    }

    // (3b) 表なのに rebirth が空配列
    const _badFrontEmptyRebirth: CardDataSource = {
        cardId: "TEST-ERR-3B",
        name: "転醒空表",
        type: "spirit",
        face: "front",
        backFace: "TEST-ERR-3B_B",
        // @ts-expect-error rebirth は1件以上の非空タプル
        rebirth: [],
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    }

    // (4a) カウント上限（countMax）を書き忘れる
    // @ts-expect-error countMax は必須
    const _badMissingCountMax: RebirthDef = {
        name: "転醒",
        levels: [1],
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        cores: { type: "none" },
        pay: null,
    }

    // (4b) コアの動かし方（cores）を書き忘れる
    // @ts-expect-error cores は必須
    const _badMissingCores: RebirthDef = {
        name: "転醒",
        levels: [1],
        countMax: 3,
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        pay: null,
    }

    // (4c) 払うもの（pay）を書き忘れる
    // @ts-expect-error pay は必須（無いときも null と書く）
    const _badMissingPay: RebirthDef = {
        name: "転醒",
        levels: [1],
        countMax: 3,
        when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
        cores: { type: "none" },
    }

    // (5) 一覧に無いきっかけを書く
    const _badWhen: RebirthDef = {
        name: "転醒",
        levels: [1],
        countMax: 3,
        // @ts-expect-error 決まった出来事一覧に無い on は書けない
        when: [{ on: "ownDraw" }],
        cores: { type: "none" },
        pay: null,
    }

    // (6) 裏に軽減を書く
    const _badBackReduction: CardDataSource = {
        cardId: "TEST-ERR-6_B",
        name: "軽減あり裏",
        type: "spirit",
        face: "back",
        frontFace: "TEST-ERR-6",
        countOnFlip: 1,
        colors: ["red"],
        cost: 5,
        // @ts-expect-error 裏面の reduction は空配列のみ
        reduction: ["red"],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    }

    void [
        _badExtraAction,
        _badNormalWithRebirth,
        _badBackWithRebirth,
        _badFrontMissingRebirth,
        _badFrontEmptyRebirth,
        _badMissingCountMax,
        _badMissingCores,
        _badMissingPay,
        _badWhen,
        _badBackReduction,
    ]
}
void _typeErrorChecks

// ---- 2. 実行時テスト用カード登録（finally で必ず戻す） ----

const TEST_FRONT_A: CardData = VALID_FRONT
const TEST_BACK_A: CardData = VALID_BACK
const TEST_FRONT_SAME_FRONT_NAME: CardData = {
    ...VALID_FRONT,
    cardId: "TEST-P2385-002",
    backFace: "TEST-P2385-002_B",
}
const TEST_BACK_DIFF_NAME: CardData = {
    ...VALID_BACK,
    cardId: "TEST-P2385-002_B",
    name: "テスト別の裏龍",
    frontFace: "TEST-P2385-002",
}
const TEST_FRONT_REPRINT: CardData = {
    ...VALID_FRONT,
    cardId: "TEST-P2385-003",
    backFace: "TEST-P2385-003_B",
}
const TEST_BACK_REPRINT: CardData = {
    ...VALID_BACK,
    cardId: "TEST-P2385-003_B",
    frontFace: "TEST-P2385-003",
}
const TEST_NORMAL_SAME_NAME: CardData = {
    ...getCard(VANILLA),
    cardId: "TEST-P2385-NORMAL",
    name: TEST_FRONT_A.name,
}
// トークン形式の番号を持つ裏面カード（トークン探しに出てはならない）
const TEST_BACK_TOKEN_LOOKALIKE: CardData = {
    ...VALID_BACK,
    cardId: "TEST-P2385-T999",
    name: "テスト裏トークン擬き",
    frontFace: "TEST-P2385-001",
}

const REGISTERED_IDS = [
    TEST_FRONT_A.cardId,
    TEST_BACK_A.cardId,
    TEST_FRONT_SAME_FRONT_NAME.cardId,
    TEST_BACK_DIFF_NAME.cardId,
    TEST_FRONT_REPRINT.cardId,
    TEST_BACK_REPRINT.cardId,
    TEST_NORMAL_SAME_NAME.cardId,
    TEST_BACK_TOKEN_LOOKALIKE.cardId,
]

for (const c of [
    TEST_FRONT_A,
    TEST_BACK_A,
    TEST_FRONT_SAME_FRONT_NAME,
    TEST_BACK_DIFF_NAME,
    TEST_FRONT_REPRINT,
    TEST_BACK_REPRINT,
    TEST_NORMAL_SAME_NAME,
    TEST_BACK_TOKEN_LOOKALIKE,
]) {
    CARD_DB.set(c.cardId, c)
}

try {
    // テストデッキを40枚に合わせるための通常カード詰め物
    const fillerIds = [...CARD_DB.values()]
        .filter((c) => !isBackFace(c) && !c.limited && c.cardId.startsWith("BS01-"))
        .slice(0, 14)
        .map((c) => c.cardId)
    function makeDeck(extra: Record<string, number>): Record<string, number> {
        const deck: Record<string, number> = { ...extra }
        let total = Object.values(deck).reduce((a, b) => a + b, 0)
        for (const id of fillerIds) {
            if (total >= 40) break
            const add = Math.min(3, 40 - total)
            deck[id] = add
            total += add
        }
        return deck
    }

    console.log("=== 2. デッキ検証：裏は断る・表は入る ===")
    {
        const backErr = validateDeckCards(makeDeck({ [TEST_BACK_A.cardId]: 1 }))
        assert(backErr !== null && backErr.includes("裏面"), `裏面はデッキに入れられない: ${String(backErr)}`)

        const frontErr = validateDeckCards(makeDeck({ [TEST_FRONT_A.cardId]: 3 }))
        assert(frontErr === null, `表面は3枚まで入る: ${String(frontErr)}`)
    }

    console.log("=== 3. デッキの同名判定（Q1264・Q542・Q544） ===")
    {
        // 普通のカードはカード名そのまま
        const vanillaCard = getCard(VANILLA)
        assert(deckCardNameKey(vanillaCard) === vanillaCard.name, "普通のカードは今までどおりカード名そのまま")

        // 表の名前だけ同じ別の両面カード・通常カードはそれぞれ3枚ずつ入る
        const diffBackDeck = makeDeck({
            [TEST_FRONT_A.cardId]: 3,
            [TEST_FRONT_SAME_FRONT_NAME.cardId]: 3,
            [TEST_NORMAL_SAME_NAME.cardId]: 3,
        })
        assert(validateDeckCards(diffBackDeck) === null, "表名だけ同じ別カード（裏違い・通常）は別に3枚ずつ入る")

        // 表も裏も同じ名前の別番号は合算して4枚で断る
        const sameBothDeck = makeDeck({
            [TEST_FRONT_A.cardId]: 2,
            [TEST_FRONT_REPRINT.cardId]: 2,
        })
        const sameErr = validateDeckCards(sameBothDeck)
        assert(sameErr !== null && sameErr.includes("同名カードは3枚まで"), `表裏とも同名の4枚は断る: ${String(sameErr)}`)
    }

    console.log("=== 4. 一覧・トークン探しに裏が出ない ===")
    {
        assert(!isBackFace(TEST_FRONT_A), "表は isBackFace=false")
        assert(isBackFace(TEST_BACK_A), "裏は isBackFace=true")
        assert(!isBackFace(getCard(VANILLA)), "通常カードは isBackFace=false")

        const deckCandidates = [...CARD_DB.values()].filter((c) => !isBackFace(c))
        assert(deckCandidates.some((c) => c.cardId === TEST_FRONT_A.cardId), "一覧候補に表は含まれる")
        assert(!deckCandidates.some((c) => c.cardId === TEST_BACK_A.cardId), "一覧候補に裏は含まれない")

        // spawnToken は裏面カードをトークン候補として拾わない
        const s = createGame("part2385-token", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
        runTurnStart(s)
        s.players.p1.reserve = 10
        const src = createInstance(VANILLA, s.turn, 1)
        s.players.p1.field.spirits.push(src)
        const before = s.players.p1.field.spirits.length
        resolveAction(s, "p1", src, { type: "spawnToken", token: TEST_BACK_TOKEN_LOOKALIKE.name, count: 1 })
        assert(s.players.p1.field.spirits.length === before, "トークン探しに裏面カードは出てこない")
    }

    console.log("=== 5. 表裏の組がそろっていないと止まる ===")
    {
        // 正しい組は通る
        assertValidCardFaces([TEST_FRONT_A, TEST_BACK_A])
        assert(findFacePairIssues([TEST_FRONT_A, TEST_BACK_A]).length === 0, "正しい表裏の組は問題なし")

        // 表だけで裏が無い
        let threw = false
        try {
            assertValidCardFaces([TEST_FRONT_A])
        } catch {
            threw = true
        }
        assert(threw, "表だけで裏が無いと例外で止まる")

        // 裏だけで表が無い
        threw = false
        try {
            assertValidCardFaces([TEST_BACK_A])
        } catch {
            threw = true
        }
        assert(threw, "裏だけで表が無いと例外で止まる")

        // 表と裏が別の番号を指している
        threw = false
        try {
            assertValidCardFaces([TEST_FRONT_A, TEST_BACK_DIFF_NAME])
        } catch {
            threw = true
        }
        assert(threw, "表と裏が互いを指していなければ例外で止まる")

        // 表が指す先が普通のカード
        const fakeBack: CardData = { ...getCard(VANILLA), cardId: TEST_BACK_A.cardId }
        threw = false
        try {
            assertValidCardFaces([TEST_FRONT_A, fakeBack])
        } catch {
            threw = true
        }
        assert(threw, "表の backFace が通常カードを指していると例外で止まる")
    }
} finally {
    for (const id of REGISTERED_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2385）")
