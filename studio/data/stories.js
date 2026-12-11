// Puppet-show stories for the studio builder. Schema:
// { id, format:'shorts'|'video', title{hi,en,ml}, hook{hi,en,ml}, lengthHint, skins[], voices{}, scenes[] }
// scene: { who:'narrator'|<skinKey>, text{hi,en,ml}, face?, action?, camera?, gap? }
// action = one CharAI call with no time prefix and no pairs/props. face names per docs/SPEECH.md.
module.exports = [
  {
    id: 'krishna-butter', format: 'shorts', lengthHint: 42,
    title: { hi: 'कृष्ण और मक्खन', en: 'Krishna and the Butter', ml: 'കൃഷ്ണയും വെണ്ണയും' },
    hook: { hi: 'मक्खन कौन चुरा गया?', en: 'Who ate the butter?', ml: 'വെണ്ണ ആരു തിന്നു?' },
    skins: ['krishna', 'gopi'],
    voices: { narrator: 'Kore', krishna: 'Zephyr', gopi: 'Leda' },
    scenes: [
      { who: 'narrator', text: { hi: 'एक छोटे से गांव में एक नीले बच्चे का एक बड़ा राज़ था।', en: 'In a small village, a little blue boy kept a big secret.', ml: 'ഒരു ചെറിയ ഗ്രാമത്തിൽ ഒരു നീല കുട്ടിക്ക് വലിയ രഹസ്യമായിരുന്നു.' }, camera: 'cam: frame(on=Krishna, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'krishna', text: { hi: 'शशि! मक्खन कौन चुरा गया?', en: 'Shh! Who took the butter?', ml: 'ശൂഹ്! വെണ്ണ ആരു മോഷ്ടിച്ചു?' }, face: 'happy', action: 'reach(at=720)' },
      { who: 'gopi', text: { hi: 'कृष्ण! कौन मेरे कुल्हड़ से मक्खन ले गया?', en: 'Krishna! Who took the butter from my pot?', ml: 'കൃഷ്ണാ! എന്റെ പാത്രത്തിൽ നിന്ന് വെണ്ണ ആരു എടുത്തു?' }, face: 'surprised', action: 'point(at=700)' },
      { who: 'narrator', text: { hi: 'कृष्ण आसमान की तरफ देखा, निर्दोष जैसा बादल।', en: 'He looked up at the sky, innocent as a cloud.', ml: 'കൃഷ്ണ ആകാശത്തേക്ക് നോക്കി, മേഘം പോലെ നിഷ്ക്കളങ്കനായി.' }, camera: 'cam: frame(on=Krishna+Gopi, over=0.6)' },
      { who: 'krishna', text: { hi: 'पर मक्खन तो मेरा है!', en: 'But the butter is mine!', ml: 'പക്ഷേ വെണ്ണ എന്റേതാണ്!' }, face: 'excited', action: 'cheer()' },
      { who: 'gopi', text: { hi: 'तो कौन बोला? तुम मेरा मक्खन खा रहे हो?', en: 'Then who said it? You are eating my butter?', ml: 'പിന്നെ ആരു പറഞ്ഞു? നീ എന്റെ വെണ്ണ തിന്നുകയാണോ?' }, face: 'angry' },
      { who: 'narrator', text: { hi: 'कृष्ण ने मुस्कुराया और चुप हो गया।', en: 'Krishna smiled and went quiet.', ml: 'കൃഷ്ണ ചിരിച്ചു, നിശ്ശബ്ദനായി.' }, action: 'nod()' },
      { who: 'krishna', text: { hi: 'ठीक है, ठीक है! मैंने खाया। लेकिन मुस्कराओ!', en: 'Okay, okay! I ate it. But smile!', ml: 'ശരി, ശരി! ഞാൻ തിന്നു. പക്ഷേ ചിരിക്കൂ!' }, face: 'happy', action: 'clap(times=2)' }
    ]
  },
  {
    id: 'hanuman-lift', format: 'shorts', lengthHint: 40,
    title: { hi: 'हनुमान और पर्वत', en: 'Hanuman and the Mountain', ml: 'ഹനുമാനും പർവ്വതവും' },
    hook: { hi: 'क्या हनुमान पर्वत उठा सकते हैं?', en: 'Can Hanuman lift a mountain?', ml: 'ഹനുമാനാൽ പർവ്വതം പിടിക്കാമോ?' },
    skins: ['hanuman', 'rama'],
    voices: { narrator: 'Kore', hanuman: 'Fenrir', rama: 'Charon' },
    scenes: [
      { who: 'narrator', text: { hi: 'लंका में सर्वशक्तिमान हनुमान का मिशन था।', en: 'In Lanka, mighty Hanuman had a mission.', ml: 'ലങ്കയിൽ ശക്തനായ ഹനുമാനുക്ക് ഒരു ദൗത്യമുണ്ടായിരുന്നു.' }, camera: 'cam: frame(on=Hanuman, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'rama', text: { hi: 'हनुमान, सीता को बचाओ!', en: 'Hanuman, save Sita!', ml: 'ഹനുമാൻ, സീതയെ രക്ഷിക്കൂ!' }, face: 'determined', action: 'point(at=700)' },
      { who: 'narrator', text: { hi: 'हनुमान ने सिर झुकाया और हिमालय की तरफ गया।', en: 'Hanuman bowed and headed for the mountain.', ml: 'ഹനുമാന വണങ്ങി ഹിമാലയത്തേക്ക് പോയി.' }, action: 'bow()' },
      { who: 'hanuman', text: { hi: 'पर्वत सारे तुम्हारा आराम है!', en: 'The whole mountain, just for you!', ml: 'മുഴുവൻ പർവ്വതവും, നിങ്ങൾക്കായി!' }, face: 'proud', action: 'jump(to=640, height=1.6)' },
      { who: 'narrator', text: { hi: 'एक कूद में पर्वत उठा, हनुमान ला रहे हैं।', en: 'In one leap, Hanuman took the mountain.', ml: 'ഒരു ചാട്ടത്തിൽ ഹനുമാന് പർവ്വതം പിടിച്ചെടുത്തു.' }, camera: 'cam: zoom(to=1.2, over=1)' },
      { who: 'hanuman', text: { hi: 'लंका के लिए जीत!', en: 'Victory for Lanka!', ml: 'ലങ്കയാക്കായി ജയം!' }, face: 'excited', action: 'cheer()' }
    ]
  },
  {
    id: 'shiva-moon', format: 'shorts', lengthHint: 38,
    title: { hi: 'शिव और चाँद', en: 'Shiva and the Moon', ml: 'ശിവയും ചന്ദ്രനും' },
    hook: { hi: 'चाँद को कौन काटता है?', en: 'Who cuts the moon?', ml: 'ചന്ദ്രനെ ആരു വെട്ടിയെടുക്കും?' },
    skins: ['shiva'], voices: { narrator: 'Kore', shiva: 'Charon' },
    scenes: [
      { who: 'narrator', text: { hi: 'प्रति माह, चाँद एक कला कम होता है।', en: 'Every month, the moon loses a sliver.', ml: 'ഓരോ മാസവും ചന്ദ്രന് ഒരു മുറിവ് കുറയുന്നു.' }, camera: 'cam: frame(on=Shiva, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'shiva', text: { hi: 'चाँद घबराता नहीं, वह वापस आता है।', en: 'The moon is not punished; it returns.', ml: 'ചന്ദ്രന് ശിക്ഷ ഇല്ല, അത് മടങ്ങിവരും.' }, face: 'proud' },
      { who: 'narrator', text: { hi: 'शिव के सिर पर चाँद साथी बनता है।', en: 'On Shiva\'s head, the moon becomes a companion.', ml: 'ശിവയുടെ തലയിൽ ചന്ദ്രന് സഹചാരിയാകുന്നു.' } },
      { who: 'shiva', text: { hi: 'क्षति का समय क्रूर नहीं, नया कल है।', en: 'Loss is not cruel; it is a new day.', ml: 'നഷ്ടം ക്രൂരതയല്ല, പുതിയ പകൽ.' }, face: 'determined', action: 'nod()' },
      { who: 'narrator', text: { hi: 'पूरा चाँद फिर आता है, क्योंकि नाश अंत नहीं।', en: 'The full moon returns, because loss is not the end.', ml: 'മുഴുമിഴിരു ചന്ദ്രന് മടങ്ങുന്നു, നാശം അവസാനം അല്ല.' }, camera: 'cam: home(over=1)' }
    ]
  },
  {
    id: 'rama-bow', format: 'shorts', lengthHint: 36,
    title: { hi: 'राम और धनुष', en: 'Rama and the Bow', ml: 'രാമയും വില്ലും' },
    hook: { hi: 'राम धनुष को मोड़ सकते हैं?', en: 'Can Rama bend the bow?', ml: 'രാമാവിനെ വില്ല് വളയ്ക്കാമോ?' },
    skins: ['rama'], voices: { narrator: 'Kore', rama: 'Sulafat' },
    scenes: [
      { who: 'narrator', text: { hi: 'स्वयंवर में सब धनुष को नहीं मोड़ सके।', en: 'At the ceremony, no one could bend the bow.', ml: 'ചടങ്ങിൽ ആരും വില്ല് വളയ്ക്കാൻ കഴിഞ്ഞില്ല.' }, camera: 'cam: frame(on=Rama, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'rama', text: { hi: 'शिव धनुष को सम्मानित करो।', en: 'Honour Shiva\'s bow.', ml: 'ശിവയുടെ വില്ലിനെ ആദരിക്കുക.' }, face: 'proud', action: 'bow()' },
      { who: 'narrator', text: { hi: 'राम ने धनुष उठाया, हल्का और शांत।', en: 'Rama lifted the bow, calm and steady.', ml: 'രാമാൻ വില്ലെടുത്തു, ശാന്തമായി.' }, action: 'reach(at=660)' },
      { who: 'rama', text: { hi: 'सब शक्ति धैर्य से आती है।', en: 'All strength comes with patience.', ml: 'എല്ലാ ശക്തിയും ക്ഷമയോടെ വരും.' }, face: 'determined', action: 'nod()' },
      { who: 'narrator', text: { hi: 'धनुष टूट गया, नया अध्याय शुरू हुआ।', en: 'The bow broke; a new chapter began.', ml: 'വില്ല് പൊട്ടി, പുതിയ അദ്ധ്യായം തുടങ്ങി.' }, camera: 'cam: shake(amount=6)' }
    ]
  },
  {
    id: 'krishna-gopi-question', format: 'video', lengthHint: 120,
    title: { hi: 'कृष्ण और गोपियों का सवाल', en: 'Krishna\'s Question to the Gopis', ml: 'കൃഷ്ണയുടെ ചോദ്യം' },
    hook: { hi: 'सबसे बड़ा सवाल क्या है?', en: 'What is the biggest question?', ml: 'ഏറ്റവും വലിയ ചോദ്യം എന്ത്?' },
    skins: ['krishna', 'gopi'], voices: { narrator: 'Kore', krishna: 'Zephyr', gopi: 'Leda' },
    scenes: [
      { who: 'narrator', text: { hi: 'वृन्दावन की शाम, गोपियाँ साथ बैठी हैं।', en: 'Evening in Vrindavan; the gopis sit together.', ml: 'വൃന്ദാവനത്തിലെ സന്ധ്യയിൽ ഗോപികൾ ചേർന്നു ഇരുന്നു.' }, camera: 'cam: frame(on=Krishna+Gopi, over=0.8)', gap: 0.2 },
      { who: 'krishna', text: { hi: 'दोस्तो, मेरा एक सवाल है।', en: 'Friends, I have a question.', ml: 'കൂട്ടുകാരേ, എനിക്കൊരു ചോദ്യം.' }, face: 'happy' },
      { who: 'krishna', text: { hi: 'जीवन में सबसे बड़ी बात क्या है?', en: 'What matters most in life?', ml: 'ജീവിതത്തിൽ ഏറ്റവും പ്രധാനം എന്ത്?' }, face: 'determined', action: 'point(at=640)' },
      { who: 'gopi', text: { hi: 'प्रेम, दोस्त!', en: 'Love, Krishna!', ml: 'സ്നേഹം, കൃഷ്ണാ!' }, face: 'happy', action: 'clap(times=2)' },
      { who: 'krishna', text: { hi: 'अच्छा, और दूसरी बात?', en: 'Good. And the next thing?', ml: 'നല്ലത്. അടുത്തത് എന്ത്?' }, action: 'nod()' },
      { who: 'gopi', text: { hi: 'दया और सच्चाई।', en: 'Kindness and truth.', ml: 'ദയയും സത്യവും.' }, face: 'proud' },
      { who: 'krishna', text: { hi: 'और अगर वो दोनों टकराएँ?', en: 'And if those two clash?', ml: 'രണ്ടും ഏറ്റുമുട്ടുമ്പോൾ?' }, face: 'surprised', action: 'shrug()' },
      { who: 'gopi', text: { hi: 'पहले सच बोलो, फिर दयालु होकर।', en: 'Tell the truth, then be kind.', ml: 'സത്യം പറഞ്ഞ് പിന്നെ ദയയുള്ളവൻ.' }, face: 'determined' },
      { who: 'krishna', text: { hi: 'सुंदर! आज तुमने सीखा।', en: 'Beautiful! You learned today.', ml: 'നല്ലത്! ഇന്ന് പഠിച്ചു.' }, face: 'happy', action: 'clap(times=2)' },
      { who: 'narrator', text: { hi: 'सबसे बड़ी बात सवाल नहीं, जवाब के साथ सेवा है।', en: 'The biggest thing is not a question, but service with the answer.', ml: 'ഏറ്റവും വലിയത് ചോദ്യമല്ല, ഉത്തരത്തോടെ സേവ.' }, action: 'idle()' },
      { who: 'krishna', text: { hi: 'पूछो, सुनो, और करो।', en: 'Ask, listen, and do.', ml: 'ചോദിക്കു, കേൾക്കു, ചെയ്യു.' }, face: 'proud', action: 'wave(hand=both)' }
    ]
  },
  {
    id: 'hanuman-curiosity', format: 'video', lengthHint: 120,
    title: { hi: 'हनुमान की जिज्ञासा', en: 'Hanuman\'s Curiosity', ml: 'ഹനുമാന്റെ കൗതുകം' },
    hook: { hi: 'जिज्ञासा क्यों शक्ति है?', en: 'Why is curiosity power?', ml: 'കൗതുകം എന്തുകൊണ്ട് ശക്തിയാകുന്നു?' },
    skins: ['hanuman'], voices: { narrator: 'Kore', hanuman: 'Fenrir' },
    scenes: [
      { who: 'narrator', text: { hi: 'छोटे हनुमान को आसमान में सूर्य दिखा।', en: 'A little Hanuman saw the sun in the sky.', ml: 'ചെറിയ ഹനുമാൻ ആകാശത്ത് സൂര്യനെ കണ്ടു.' }, camera: 'cam: frame(on=Hanuman, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'hanuman', text: { hi: 'वो जो चमक रहा है, वो क्या है?', en: 'What is that thing that shines?', ml: 'തിളങ്ങുന്നത് എന്താണ്?' }, face: 'surprised', action: 'look(at=up)' },
      { who: 'narrator', text: { hi: 'वो उसे फल समझा और आसमान की तरफ बढ़ा।', en: 'He thought it was a fruit and rose toward the sky.', ml: 'അത് പഴം ആണെന്ന് കരുതി ആകാശത്തേക്ക് ഉയർന്നു.' }, action: 'jump(to=640, height=1.8)' },
      { who: 'hanuman', text: { hi: 'जरा और ऊपर!', en: 'A little higher!', ml: 'ഇനിയും മുകളിലേക്ക്!' }, face: 'determined', action: 'jump(to=640, height=2.4)' },
      { who: 'narrator', text: { hi: 'वो पहुँचा, पर सूर्य जितना ऊपर वो भी ऊपर।', en: 'He reached, but the sun rose as he rose.', ml: 'എത്തി, പക്ഷേ സൂര്യനും ഉയർന്നു.' } },
      { who: 'narrator', text: { hi: 'एक महापुरुष मिला जिसने कहा: पूछो, लेकिन परिमाण से मत।', en: 'A sage said: seek, but not by size.', ml: 'ഒരു ഋഷി പറഞ്ഞു: അന്വേഷിക്കു, പക്ഷേ വലുപ്പം കൊണ്ടല്ല.' }, action: 'bow()' },
      { who: 'hanuman', text: { hi: 'तो मैं कैसे जानूँ?', en: 'Then how do I know?', ml: 'പിന്നെ എനിക്ക് എങ്ങനെ അറിയാം?' }, face: 'shy' },
      { who: 'narrator', text: { hi: 'सच्ची जिज्ञासा हृदय से पूछती है, बढ़ती है, रुकती नहीं।', en: 'True curiosity asks with the heart, keeps growing, never stops.', ml: 'യഥാർഥ കൗതുകം ഹൃദയത്തിൽ നിന്ന് ചോദിക്കും, വളരും, നിർത്തില്ല.' } },
      { who: 'hanuman', text: { hi: 'मैं अलग करने आया नहीं, मैं सेवा करने आया।', en: 'I did not come to take apart, I came to serve.', ml: 'ഞാൻ വേർപെടുത്താൻ വന്നതല്ല, സേവിക്കാൻ വന്നു.' }, face: 'proud', action: 'nod()' },
      { who: 'narrator', text: { hi: 'वो नीचे आया और असली काम किया।', en: 'He came down and did the real work.', ml: 'താഴേക്ക് വന്ന് യഥാർഥ ജോലി ചെയ്തു.' }, camera: 'cam: home(over=1)' }
    ]
  },
  {
    id: 'shiva-tandava', format: 'video', lengthHint: 130,
    title: { hi: 'शिव का तांडव', en: 'Shiva\'s Cosmic Dance', ml: 'ശിവയുടെ താണ്ഡവം' },
    hook: { hi: 'नृत्य क्यों सृष्टि है?', en: 'Why is dance creation?', ml: 'നൃത്തം എന്തുകൊണ്ട് സൃഷ്ടിയാകുന്നു?' },
    skins: ['shiva'], voices: { narrator: 'Kore', shiva: 'Gacrux' },
    scenes: [
      { who: 'narrator', text: { hi: 'शिव नाचते हैं, और ब्रह्मांड घूमता है।', en: 'Shiva dances, and the universe turns.', ml: 'ശിവ നൃത്തം കളിക്കും, പ്രപഞ്ചം തിരിയും.' }, camera: 'cam: frame(on=Shiva, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'shiva', text: { hi: 'हर सृष्टि मेरा नृत्य है।', en: 'Every creation is my dance.', ml: 'ഓരോ സൃഷ്ടിയും എന്റെ നൃത്തം.' }, face: 'proud', action: 'dance()' },
      { who: 'narrator', text: { hi: 'दामरु ताल देता है, अग्नि रोशनी।', en: 'The drum keeps time, fire gives light.', ml: 'ദമരു താളം നൽകും, അഗ്നി പ്രകാശം.' } },
      { who: 'shiva', text: { hi: 'सृजन, पालन, संहार — सब एक ताल में।', en: 'Creation, preservation, destruction — one beat.', ml: 'സൃഷ്ടി, രക്ഷ, നാശം — ഒരു താളം.' }, face: 'determined' },
      { who: 'narrator', text: { hi: 'तांडव विनाश नहीं, बल्कि पुनर्जन्म है।', en: 'Tandava is not destruction, but rebirth.', ml: 'താണ്ഡവം നാശമല്ല, പുനർജന്മ.' } },
      { who: 'shiva', text: { hi: 'जो रोकता है, वो नाच रहा है।', en: 'Even what stops is dancing.', ml: 'നിർത്തുന്നത് പോലും നർത്തിക്കുകയാണ്.' }, action: 'clap(times=2)' },
      { who: 'narrator', text: { hi: 'माया का स्थिति बदलता है, ब्रह्म नहीं।', en: 'Maya shifts; Brahman does not.', ml: 'മായ മാറും, ബ്രഹ്മം മാറില്ല.' } },
      { who: 'shiva', text: { hi: 'शांत बीच में मैं नाचता हूँ।', en: 'In stillness, I dance.', ml: 'നിശ്ശബ്ദതയിൽ ഞാൻ നൃത്തം കളിക്കും.' }, face: 'neutral', action: 'idle()' },
      { who: 'narrator', text: { hi: 'हर नृत्य एक याद है कि सब बदलता है।', en: 'Every dance reminds us all things change.', ml: 'ഓരോ നൃത്തവും എല്ലാം മാറുന്നുവെന്ന് ഓർമ്മിപ്പിക്കുന്നു.' } },
      { who: 'shiva', text: { hi: 'नाचो, पर अंत में शांत हो जाओ।', en: 'Dance, but be still at the end.', ml: 'നർത്തിക്കു, പിന്നെ ശാന്തമായി അവസാനിക്കുക.' }, face: 'happy', action: 'nod()' }
    ]
  },
  {
    id: 'krishna-flute', format: 'video', lengthHint: 120,
    title: { hi: 'कृष्ण की बाँसुरी', en: 'Krishna\'s Flute', ml: 'കൃഷ്ണയുടെ ഓടക്കുഴൽ' },
    hook: { hi: 'बाँसुरी सबको क्यों बुलाती है?', en: 'Why does the flute call everyone?', ml: 'ഓടക്കുഴൽ എന്തുകൊണ്ട് എല്ലാവരെയും വിളിക്കുന്നു?' },
    skins: ['krishna', 'gopi'], voices: { narrator: 'Kore', krishna: 'Zephyr', gopi: 'Leda' },
    scenes: [
      { who: 'narrator', text: { hi: 'साँझ में कृष्ण बाँसुरी बजाते हैं।', en: 'At dusk, Krishna plays the flute.', ml: 'സന്ധ്യയിൽ കൃഷ്ണ ഓടക്കുഴൽ വായിക്കുന്നു.' }, camera: 'cam: frame(on=Krishna, top=head, bottom=chest, x=0.35, over=0)', gap: 0.2 },
      { who: 'krishna', text: { hi: 'याद आती है? यही सुर था।', en: 'Remember this tune?', ml: 'ഓർക്കുന്നോ? ഇതായിരുന്നു താളം.' }, face: 'proud', action: 'reach(at=650)' },
      { who: 'narrator', text: { hi: 'गोपियाँ खेत छोड़कर आती हैं।', en: 'The gopis leave their fields and come.', ml: 'ഗോപികൾ കൃഷി ഉപേക്ഷിച്ച് വരുന്നു.' } },
      { who: 'gopi', text: { hi: 'यह सुर दिल को खींचता है!', en: 'This tune pulls at my heart!', ml: 'ഈ താളം ഹൃദയം വലിക്കുന്നു!' }, face: 'surprised', action: 'walk(to=660)' },
      { who: 'krishna', text: { hi: 'सुर सबका नाम लेता है, बिना शब्द।', en: 'The tune says your name without words.', ml: 'താളം പേര് പറയാതെ പേരെടുക്കും.' }, action: 'nod()' },
      { who: 'gopi', text: { hi: 'और बजाओ, हम सुनती हैं।', en: 'Keep playing, we are listening.', ml: 'കളിക്കു, ഞങ്ങൾ കേൾക്കും.' }, face: 'happy' },
      { who: 'narrator', text: { hi: 'सारा वृन्दावन ताल में आ जाता है।', en: 'All Vrindavan comes into rhythm.', ml: 'മുഴുവൻ വൃന്ദാവനവും താളത്തിൽ വരുന്നു.' }, camera: 'cam: frame(on=Krishna+Gopi, over=1)' },
      { who: 'krishna', text: { hi: 'प्रेम की भाषा सुर है।', en: 'Love\'s language is music.', ml: 'സ്നേഹത്തിന്റെ ഭാഷ സംഗീതം.' }, face: 'happy', action: 'dance()' },
      { who: 'gopi', text: { hi: 'हम भी नाचती हैं!', en: 'We dance too!', ml: 'ഞങ്ങൾക്കും നർത്തിക്കാം!' }, face: 'excited', action: 'clap(times=3)' },
      { who: 'narrator', text: { hi: 'बाँसुरी का आख़िरी सुर सबको मिला देता है।', en: 'The flute\'s last note joins everyone.', ml: 'ഓടക്കുഴലിന്റെ അവസാന സ്വരം എല്ലാവരെയും ചേർക്കും.' }, camera: 'cam: home(over=1)' }
    ]
  }
];
