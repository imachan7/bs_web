// サーバー／クライアント共有のルール判定層。
//
// ここに置く関数は「盤面（Board）とカードマスタだけで答えが決まる純粋な述語」に限る。
// サーバー（GameState）とクライアント（GameView）の双方から同じ実装を呼ぶことで、
// 二重実装によるロジックのズレ（型エラーにならず実対戦でしか露見しない）を根絶する。
//
// 制約: node:fs 等の node 組み込みモジュールを import しないこと（esbuild でクライアントへバンドルするため）。
// カードマスタは shared/cardDb.ts の注入経由で参照する。
// 中身は shared/rules/ の下に概念ごとに分けてある（2026-09-26）。import 側を変えずに済むよう、ここから再輸出する

export * from "./rules/level"
export * from "./rules/symbols"
export * from "./rules/keywordState"
export * from "./rules/pierce"
export * from "./rules/pierceGrant"
export * from "./rules/resistance"
export * from "./rules/bp"
export * from "./rules/targetFilter"
export * from "./rules/attackLimit"
export * from "./rules/constraints"
export * from "./rules/braveIgnore"
export * from "./rules/tegamotoBan"
export * from "./rules/activationUseFee"
export * from "./rules/coreIntake"
export * from "./rules/cantRefresh"
export * from "./rules/lifeGuard"
export * from "./rules/summonToll"
export * from "./rules/summonLevelCost"
export * from "./rules/onlyUsableBy"
export * from "./rules/activation"
export * from "./rules/activatedCondition"
export * from "./rules/effectHeading"
export * from "./rules/triggerSuppression"
export * from "./rules/handImmunity"
export * from "./rules/cardSelfImmunity"
export * from "./rules/accelUse"
export * from "./rules/soulCore"
export * from "./rules/magicAs"
export * from "./rules/kourinOriginMagic"
export * from "./rules/nexusCount"
export * from "./rules/flashSummon"
export * from "./rules/imajin"
export * from "./rules/braveKind"
export * from "./rules/sagaBrave"
export * from "./rules/grandwalker"
export * from "./rules/tenshin"
export * from "./rules/attack"
export * from "./rules/attackStepGate"
export * from "./rules/kyoka"
export * from "./rules/payResolve"
export * from "./rules/stepCondition"
export * from "./rules/soulCorePayRewrite"
export * from "./rules/battleSides"
export * from "./rules/coAttack"
