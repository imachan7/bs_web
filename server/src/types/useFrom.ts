// 使うカードの場所（使用税の判定）。型ファイルからエンジン側（shared/rules/handCardTax.ts）を取り込むと、
// カードデータの型検査がエンジンのコードまで巻き込んで落ちるので、型だけここに置く
export type UseFrom = { zone: "hand" | "tegamoto" | "tegamotoFaceDown" | "trash"; cardId?: string }
