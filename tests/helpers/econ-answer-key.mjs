export function fixtureAnswer(item){
  if(item.format==='structured')return Object.fromEntries(Object.entries(item.key).map(([id,part])=>[id,part.answer]));
  if(item.format==='multipart')return Object.fromEntries(item.parts.map(part=>[part.id,part.answer]));
  return item.format==='choice'?item.answerIndex:item.answer;
}
