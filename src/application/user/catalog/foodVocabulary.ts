/** Lexical equivalence only: these words do not certify a product recipe. */
export const ingredientVocabulary:Record<string,string[]>={
 oil:['oil','tel','तेल'],
 potato:['potato','potatoes','aloo','alu','aaloo','batata','आलू','बटाटा'],
 tomato:['tomato','tomatoes','tamatar','टमाटर'],
 okra:['okra','bhindi','भिंडी'],
 eggplant:['eggplant','brinjal','baingan','बैंगन'],
 curd:['curd','yogurt','yoghurt','dahi','दही'],
};
export const textureVocabulary:Record<string,string[]>={soft:['soft','naram','नरम','मुलायम'],crispy:['crispy','crisp','kurkura','कुरकुरा'],crunchy:['crunchy'],creamy:['creamy']};
// Meaningful but unverified modifiers must not be fuzzy-corrected into food names.
// Exact catalog names still take priority; these require clarification otherwise.
export const unresolvedFoodModifiers=new Set('light lighter halka halki हल्का हल्की हलका हलकी filling heavy healthy healthful nutritious nutritional organic fresh freshness lite'.split(' '));
export const countWords:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,dozen:12,ek:1,do:2,teen:3,char:4,paanch:5,panch:5,chhe:6,saat:7,aath:8,nau:9,das:10,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10};

export const tasteVocabulary:Record<string,string[]>={savoury:['savoury','savory','namkeen','नमकीन'],sweet:['sweet','meeth','meetha','mitha','meethi','मीठा','मीठी','मिठा'],sour:['sour','tangy','khatta','khata','khatti','खट्टा','खट्टी'],spicy:['spicy','teekha','tikha','teekhi','teekhe','tikhe','thikha','thikhi','thikhe','तीखा','तीखी','तीखे','masaledar','मसालेदार'],chatpata:['chatpata','chatpati','चटपटा','चटपटी']};
