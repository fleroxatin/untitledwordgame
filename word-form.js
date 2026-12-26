// A leading symbol is part of the spelling, including any later punctuation.
export function cleanWord(word){
 if(/^[\p{P}\p{S}\u02bb\u02bc]/u.test(word))return word
 return word.replace(/['\u2018\u2019\u02bb\u02bc]/gu,'').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
}

// Dictionary spellings only. The prefix also occurs mid-compound, e.g. ditertbutyl.
export function stripTert(word){
 return word.replace(/tert[ -]*(?=but(?:yl|ox)|amyl)/gi,'')
}
