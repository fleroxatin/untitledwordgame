// A leading symbol is part of the spelling, including any later punctuation.
export function cleanWord(word){
 if(/^[\p{P}\p{S}]/u.test(word))return word
 return word.replace(/['\u2018\u2019\u02bc]/gu,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
}
