/* 中醫院 (its own building, not a corner of the clinic): every patient has a
   different constitution, so the doctor's formula, the herbs grabbed from the
   cabinet, their weights and the finished packet all differ per patient.
   A returning patient （複診） is visibly better — dampness lighter, pulse
   steadier — and the formula is adjusted, never the same as the first visit. */
export interface TcmHerb { name: string; grams: number; color: string }
export interface TcmVisit {
  constitution: string; symptoms: string; pulse: string;
  formula: string; treatment: string; herbs: TcmHerb[];
  /** What the doctor says has improved since last time (follow-ups only). */
  better?: string;
}
export interface TcmPatient {
  name: string; packet: string; packetColor: string;
  /** 診金 + 藥費 in dollars; paid at the counter into 小團 & 小鼠's wallet. */
  fee: number;
  /** [初診, 第一次複診, 之後複診] — each step better than the one before. */
  visits: [TcmVisit, TcmVisit, TcmVisit];
}
export const TCM_PATIENTS: TcmPatient[] = [
  { name: "阿明", packet: "黃紙藥包", packetColor: "#d9a441", fee: 88, visits: [
    { constitution: "濕熱體質", symptoms: "口苦、臉上冒痘、大便黏", pulse: "脈滑數，舌苔黃膩", formula: "清熱利濕方", treatment: "拔罐（深紫罐印，濕熱淤堵）",
      herbs: [{ name: "茵陳", grams: 15, color: "#8a9a5b" }, { name: "黃芩", grams: 10, color: "#c9a227" }, { name: "薏苡仁", grams: 30, color: "#e8dcc0" }, { name: "茯苓", grams: 15, color: "#f2ead8" }, { name: "梔子", grams: 9, color: "#b3542e" }] },
    { constitution: "濕熱減輕，偏脾虛濕困", symptoms: "口不苦了，痘少了，大便沒那麼黏", pulse: "脈滑而不數，舌苔薄黃，濕氣明顯減輕", formula: "健脾祛濕方（減清熱、加健脾）", treatment: "拔罐（罐印變淡紅，濕熱退了）",
      better: "濕氣減輕大半，脈象平穩多了，這次少用苦寒藥，改健脾把濕排乾淨。",
      herbs: [{ name: "茵陳", grams: 9, color: "#8a9a5b" }, { name: "薏苡仁", grams: 20, color: "#e8dcc0" }, { name: "茯苓", grams: 15, color: "#f2ead8" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "陳皮", grams: 9, color: "#d98a3d" }] },
    { constitution: "接近平和，脾胃漸強", symptoms: "胃口好，臉乾淨，大便成形", pulse: "脈緩而有力，舌苔薄白，脈象平穩", formula: "健脾鞏固方（輕劑調理）", treatment: "艾灸足三里（溫養脾胃）",
      better: "體質接近平和了，藥量減輕，鞏固一段時間就可以停藥。",
      herbs: [{ name: "茯苓", grams: 12, color: "#f2ead8" }, { name: "白朮", grams: 10, color: "#e0cfa8" }, { name: "薏苡仁", grams: 15, color: "#e8dcc0" }, { name: "山藥", grams: 15, color: "#f5eedd" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
  ] },
  { name: "小雪", packet: "白紙藥包", packetColor: "#f2ead8", fee: 92, visits: [
    { constitution: "氣虛體質", symptoms: "容易累、說話沒力氣、愛出汗", pulse: "脈細弱，舌淡苔薄", formula: "補氣健脾方", treatment: "針灸（足三里、氣海補氣）",
      herbs: [{ name: "黃芪", grams: 30, color: "#d9b07c" }, { name: "黨參", grams: 15, color: "#c8a165" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "山藥", grams: 20, color: "#f5eedd" }, { name: "大棗", grams: 6, color: "#8e2f2f" }] },
    { constitution: "氣虛好轉，脾胃漸復", symptoms: "沒那麼累，汗少了，說話有力氣", pulse: "脈細但有力，舌色轉淡紅，脈象穩了", formula: "益氣養血方（加當歸養血）", treatment: "針灸（足三里、血海）",
      better: "氣補上來了，脈比上次有力，這次氣血一起養。",
      herbs: [{ name: "黃芪", grams: 20, color: "#d9b07c" }, { name: "黨參", grams: 12, color: "#c8a165" }, { name: "當歸", grams: 10, color: "#c08a55" }, { name: "白朮", grams: 10, color: "#e0cfa8" }, { name: "大棗", grams: 6, color: "#8e2f2f" }] },
    { constitution: "氣血漸足，接近平和", symptoms: "精神好，爬樓梯不喘", pulse: "脈緩有力，舌淡紅苔薄白", formula: "補氣鞏固方（輕劑）", treatment: "艾灸氣海（溫補元氣）",
      better: "恢復得很好，減量鞏固，之後食療就夠了。",
      herbs: [{ name: "黃芪", grams: 15, color: "#d9b07c" }, { name: "山藥", grams: 15, color: "#f5eedd" }, { name: "茯苓", grams: 10, color: "#f2ead8" }, { name: "大棗", grams: 5, color: "#8e2f2f" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
  ] },
  { name: "陳爺爺", packet: "紅紙藥包", packetColor: "#b34f38", fee: 85, visits: [
    { constitution: "血瘀體質", symptoms: "肩背刺痛、臉色暗、嘴唇偏紫", pulse: "脈澀，舌邊有瘀點", formula: "活血化瘀方", treatment: "刮痧（紅紫痧痕慢慢顯出來）",
      herbs: [{ name: "丹參", grams: 20, color: "#7e3a2e" }, { name: "川芎", grams: 10, color: "#a9743f" }, { name: "紅花", grams: 6, color: "#c93b3b" }, { name: "桃仁", grams: 9, color: "#d9a08a" }, { name: "當歸", grams: 12, color: "#c08a55" }] },
    { constitution: "血瘀減輕，氣血漸通", symptoms: "肩背不刺痛了，臉色亮了", pulse: "脈澀轉緩，舌邊瘀點變淡，脈象順多了", formula: "活血通絡方（減破血、加補氣）", treatment: "刮痧（痧痕淡紅，出痧少了）",
      better: "淤堵通了大半，脈不澀了，這次活血加補氣，推著血走。",
      herbs: [{ name: "丹參", grams: 15, color: "#7e3a2e" }, { name: "川芎", grams: 8, color: "#a9743f" }, { name: "黃芪", grams: 15, color: "#d9b07c" }, { name: "當歸", grams: 10, color: "#c08a55" }, { name: "雞血藤", grams: 12, color: "#8e4a3a" }] },
    { constitution: "氣血通暢，筋骨漸強", symptoms: "肩背輕鬆，晨運打太極", pulse: "脈緩有力，舌色正常，脈象平穩", formula: "益氣活血鞏固方", treatment: "拔罐（淡粉罐印，循環好了）",
      better: "恢復得不錯，輕劑鞏固，太極繼續打。",
      herbs: [{ name: "丹參", grams: 10, color: "#7e3a2e" }, { name: "黃芪", grams: 12, color: "#d9b07c" }, { name: "當歸", grams: 8, color: "#c08a55" }, { name: "杜仲", grams: 10, color: "#6b4a36" }, { name: "大棗", grams: 5, color: "#8e2f2f" }] },
  ] },
  { name: "小云", packet: "青紙藥包", packetColor: "#5f8a78", fee: 80, visits: [
    { constitution: "上火體質", symptoms: "喉嚨痛、口乾、睡不好", pulse: "脈數，舌尖紅", formula: "清心降火方", treatment: "拔罐（鮮紅罐印，上火有熱）",
      herbs: [{ name: "金銀花", grams: 15, color: "#e8d48a" }, { name: "連翹", grams: 12, color: "#8a6b3f" }, { name: "麥冬", grams: 15, color: "#efe3c8" }, { name: "菊花", grams: 10, color: "#f3d48a" }, { name: "甘草", grams: 6, color: "#b08d57" }] },
    { constitution: "火退大半，偏陰虛", symptoms: "喉嚨不痛，睡得著了，還是口乾", pulse: "脈數轉緩，舌尖不紅了，脈象平穩下來", formula: "養陰清熱方（減苦寒、加養陰）", treatment: "拔罐（罐印淡紅，熱退了）",
      better: "火降下來了，脈不急了，這次改養陰，免得反覆上火。",
      herbs: [{ name: "麥冬", grams: 15, color: "#efe3c8" }, { name: "生地", grams: 12, color: "#4a3226" }, { name: "菊花", grams: 8, color: "#f3d48a" }, { name: "玉竹", grams: 10, color: "#e8dcc0" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
    { constitution: "陰陽漸平，接近平和", symptoms: "睡眠好，口不乾", pulse: "脈緩平穩，舌淡紅苔薄", formula: "養陰安神鞏固方", treatment: "針灸（神門、三陰交安神）",
      better: "調理得差不多了，鞏固安神，早睡就好。",
      herbs: [{ name: "麥冬", grams: 10, color: "#efe3c8" }, { name: "百合", grams: 12, color: "#f2ead8" }, { name: "酸棗仁", grams: 10, color: "#8a5a3c" }, { name: "枸杞", grams: 8, color: "#c0392b" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
  ] },
  { name: "小麗", packet: "綠紙藥包", packetColor: "#61805a", fee: 86, visits: [
    { constitution: "脾胃虛體質", symptoms: "吃一點就脹、胃口差、怕冷", pulse: "脈緩弱，舌淡胖有齒痕", formula: "健脾和胃方", treatment: "針灸（中脘、足三里健脾）",
      herbs: [{ name: "砂仁", grams: 6, color: "#9a7b4f" }, { name: "陳皮", grams: 9, color: "#d98a3d" }, { name: "茯苓", grams: 15, color: "#f2ead8" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "生薑", grams: 3, color: "#e8c98a" }] },
    { constitution: "脾胃好轉，濕氣減輕", symptoms: "吃飯香了，不怎麼脹，手腳暖了", pulse: "脈緩有力，齒痕變淺，脈象穩了", formula: "健脾溫中方（加黨參補氣）", treatment: "艾灸中脘（溫胃散寒）",
      better: "脾胃運化好了，濕氣輕了，這次加補氣，把胃口養回來。",
      herbs: [{ name: "黨參", grams: 12, color: "#c8a165" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "茯苓", grams: 12, color: "#f2ead8" }, { name: "陳皮", grams: 6, color: "#d98a3d" }, { name: "砂仁", grams: 5, color: "#9a7b4f" }] },
    { constitution: "脾胃漸強，接近平和", symptoms: "胃口好，不怕冷了", pulse: "脈緩有力，舌淡紅無齒痕", formula: "健脾鞏固方（輕劑）", treatment: "艾灸足三里（鞏固脾胃）",
      better: "恢復得很好，輕劑鞏固，注意三餐定時。",
      herbs: [{ name: "山藥", grams: 15, color: "#f5eedd" }, { name: "茯苓", grams: 10, color: "#f2ead8" }, { name: "白朮", grams: 10, color: "#e0cfa8" }, { name: "蓮子", grams: 10, color: "#e8dcc0" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
  ] },
  { name: "阿姨", packet: "紫紙藥包", packetColor: "#9e6ea8", fee: 90, visits: [
    { constitution: "陰虛體質", symptoms: "手心熱、夜裡出汗、口乾", pulse: "脈細數，舌紅少苔", formula: "滋陰清熱方", treatment: "刮痧（淡紅痧，輕刮滋陰）",
      herbs: [{ name: "生地", grams: 20, color: "#4a3226" }, { name: "玄參", grams: 15, color: "#5c4632" }, { name: "麥冬", grams: 15, color: "#efe3c8" }, { name: "玉竹", grams: 12, color: "#e8dcc0" }, { name: "枸杞", grams: 10, color: "#c0392b" }] },
    { constitution: "陰虛好轉，虛熱減輕", symptoms: "夜裡不出汗了，手心不熱", pulse: "脈細而不數，舌苔長回來一點，脈象平穩多了", formula: "滋陰養血方（加當歸、白芍）", treatment: "刮痧（痧很淡，輕刮即可）",
      better: "陰補回來了，虛熱退了，這次陰血一起養。",
      herbs: [{ name: "生地", grams: 15, color: "#4a3226" }, { name: "麥冬", grams: 12, color: "#efe3c8" }, { name: "當歸", grams: 10, color: "#c08a55" }, { name: "白芍", grams: 10, color: "#e8d8c8" }, { name: "枸杞", grams: 10, color: "#c0392b" }] },
    { constitution: "陰陽漸平，接近平和", symptoms: "睡得好，口不乾", pulse: "脈緩平穩，舌淡紅苔薄", formula: "滋陰鞏固方（輕劑）", treatment: "針灸（三陰交、太溪滋陰）",
      better: "調理得差不多了，鞏固一段，之後食療養陰。",
      herbs: [{ name: "玉竹", grams: 10, color: "#e8dcc0" }, { name: "麥冬", grams: 10, color: "#efe3c8" }, { name: "枸杞", grams: 8, color: "#c0392b" }, { name: "百合", grams: 10, color: "#f2ead8" }, { name: "甘草", grams: 5, color: "#b08d57" }] },
  ] },
];
/** The visit a patient is on: 0 = 初診， 1 = 第一次複診， 2+ = 之後複診. */
export const tcmVisit = (pt: TcmPatient, done: number): TcmVisit => pt.visits[Math.min(done, 2)]!;
export const TCM_STAGES = ["候診等叫號", "護士喊名字", "把脈問診", "開藥方", "候診區等抓藥", "抓藥稱藥包藥", "付錢取藥"] as const;

/* New patients who join the waiting list as cured patients are discharged.
   Each has the same three-step course: 初診 → 複診好轉 (constitution
   improved, formula adjusted) → 鞏固複診, after which they are fully
   cured, thank the doctor, leave, and the next new patient joins. */
interface NewPatientSpec {
  name: string; packet: string; packetColor: string; fee: number;
  constitution: string; symptoms: string; pulse: string; formula: string; treatment: string;
  betterConstitution: string; betterSymptoms: string; betterPulse: string;
  betterFormula: string; betterTreatment: string; better: string;
  herbs: TcmHerb[]; betterHerbs: TcmHerb[];
}
const newPatient = (s: NewPatientSpec): TcmPatient => ({
  name: s.name, packet: s.packet, packetColor: s.packetColor, fee: s.fee,
  visits: [
    { constitution: s.constitution, symptoms: s.symptoms, pulse: s.pulse, formula: s.formula, treatment: s.treatment, herbs: s.herbs },
    {
      constitution: s.betterConstitution, symptoms: s.betterSymptoms, pulse: s.betterPulse,
      formula: s.betterFormula, treatment: s.betterTreatment, better: s.better, herbs: s.betterHerbs,
    },
    {
      constitution: "接近平和，恢復得很好", symptoms: "症狀基本消失，精神好", pulse: "脈緩有力，舌淡紅苔薄白，脈象平穩",
      formula: "鞏固調理方（輕劑）", treatment: "艾灸足三里（鞏固體質）",
      better: "已經完全好了，這次輕劑鞏固，之後不用再來複診，恭喜結案！",
      herbs: s.betterHerbs.map((h) => ({ ...h, grams: Math.max(5, Math.round(h.grams * 0.7)) })),
    },
  ],
});
export const TCM_NEW_PATIENTS: TcmPatient[] = [
  newPatient({
    name: "阿強", packet: "藍紙藥包", packetColor: "#5b7fa6", fee: 84,
    constitution: "痰濕體質", symptoms: "頭重身困、痰多、胸悶", pulse: "脈滑，舌苔白膩", formula: "燥濕化痰方", treatment: "拔罐（紫紅罐印，痰濕淤堵）",
    betterConstitution: "痰濕減輕，胸口鬆了", betterSymptoms: "頭不重了，痰少了", betterPulse: "脈滑轉緩，舌苔變薄，脈象順多了",
    betterFormula: "健脾化痰方（加健脾斷痰源）", betterTreatment: "拔罐（罐印淡紅，濕氣退了）",
    better: "痰濕化了大半，脈不滑了，這次健脾，讓痰不再生。",
    herbs: [{ name: "半夏", grams: 9, color: "#e8dcc0" }, { name: "陳皮", grams: 9, color: "#d98a3d" }, { name: "茯苓", grams: 15, color: "#f2ead8" }, { name: "蒼朮", grams: 10, color: "#a9743f" }, { name: "薏苡仁", grams: 20, color: "#e8dcc0" }],
    betterHerbs: [{ name: "半夏", grams: 6, color: "#e8dcc0" }, { name: "陳皮", grams: 6, color: "#d98a3d" }, { name: "茯苓", grams: 12, color: "#f2ead8" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "山藥", grams: 15, color: "#f5eedd" }],
  }),
  newPatient({
    name: "小芬", packet: "粉紙藥包", packetColor: "#e58aa5", fee: 88,
    constitution: "氣鬱體質", symptoms: "胸悶愛嘆氣、睡不好、情緒低", pulse: "脈弦，舌邊偏紅", formula: "疏肝解鬱方", treatment: "針灸（太衝、內關疏肝安神）",
    betterConstitution: "肝氣漸舒，心情開朗", betterSymptoms: "不嘆氣了，睡得沉", betterPulse: "脈弦轉緩，舌色正常，脈象平穩下來",
    betterFormula: "疏肝養血方（加當歸、白芍）", betterTreatment: "針灸（太衝、三陰交）",
    better: "氣順了，脈不弦了，這次疏肝加養血，心情會更好。",
    herbs: [{ name: "柴胡", grams: 9, color: "#8a9a5b" }, { name: "香附", grams: 10, color: "#6b4a36" }, { name: "白芍", grams: 12, color: "#e8d8c8" }, { name: "酸棗仁", grams: 12, color: "#8a5a3c" }, { name: "甘草", grams: 5, color: "#b08d57" }],
    betterHerbs: [{ name: "柴胡", grams: 6, color: "#8a9a5b" }, { name: "當歸", grams: 10, color: "#c08a55" }, { name: "白芍", grams: 12, color: "#e8d8c8" }, { name: "茯苓", grams: 10, color: "#f2ead8" }, { name: "玫瑰花", grams: 6, color: "#c94f72" }],
  }),
  newPatient({
    name: "王伯", packet: "灰紙藥包", packetColor: "#9aa0a6", fee: 82,
    constitution: "陽虛體質", symptoms: "怕冷、手腳冰涼、腰膝酸軟", pulse: "脈沉遲，舌淡胖", formula: "溫陽補腎方", treatment: "艾灸關元、腎俞（溫陽散寒）",
    betterConstitution: "陽氣漸復，手腳暖了", betterSymptoms: "不那麼怕冷，腰有力了", betterPulse: "脈沉轉緩有力，舌色轉淡紅",
    betterFormula: "溫陽健脾方（加黨參、白朮）", betterTreatment: "艾灸足三里、關元",
    better: "陽氣補回來了，脈有力了，這次脾腎一起溫。",
    herbs: [{ name: "附子", grams: 6, color: "#4a3226" }, { name: "肉桂", grams: 5, color: "#8e4a3a" }, { name: "熟地", grams: 15, color: "#3a2a1c" }, { name: "杜仲", grams: 12, color: "#6b4a36" }, { name: "山藥", grams: 15, color: "#f5eedd" }],
    betterHerbs: [{ name: "肉桂", grams: 4, color: "#8e4a3a" }, { name: "黨參", grams: 12, color: "#c8a165" }, { name: "白朮", grams: 10, color: "#e0cfa8" }, { name: "杜仲", grams: 10, color: "#6b4a36" }, { name: "枸杞", grams: 10, color: "#c0392b" }],
  }),
  newPatient({
    name: "小玉", packet: "白紙藥包", packetColor: "#fdfcfa", fee: 90,
    constitution: "血虛體質", symptoms: "臉色白、頭暈、心慌", pulse: "脈細，舌淡苔薄", formula: "補血養心方", treatment: "針灸（血海、足三里補血）",
    betterConstitution: "血虛好轉，臉色紅潤", betterSymptoms: "不頭暈了，心不慌", betterPulse: "脈細轉緩有力，舌色淡紅",
    betterFormula: "氣血雙補方（加黃芪補氣生血）", betterTreatment: "艾灸血海、氣海",
    better: "血補上來了，脈有力了，這次氣血一起補。",
    herbs: [{ name: "當歸", grams: 12, color: "#c08a55" }, { name: "熟地", grams: 15, color: "#3a2a1c" }, { name: "白芍", grams: 12, color: "#e8d8c8" }, { name: "川芎", grams: 8, color: "#a9743f" }, { name: "大棗", grams: 6, color: "#8e2f2f" }],
    betterHerbs: [{ name: "黃芪", grams: 15, color: "#d9b07c" }, { name: "當歸", grams: 10, color: "#c08a55" }, { name: "白芍", grams: 10, color: "#e8d8c8" }, { name: "龍眼肉", grams: 10, color: "#a9743f" }, { name: "大棗", grams: 5, color: "#8e2f2f" }],
  }),
  newPatient({
    name: "阿杰", packet: "橙紙藥包", packetColor: "#e08a4c", fee: 86,
    constitution: "濕困體質", symptoms: "身重乏力、食慾差、大便溏", pulse: "脈濡，舌苔白厚", formula: "芳香化濕方", treatment: "拔罐（深紅罐印，濕氣重）",
    betterConstitution: "濕氣減輕，身子輕了", betterSymptoms: "有食慾了，大便成形", betterPulse: "脈濡轉緩，舌苔變薄",
    betterFormula: "健脾化濕方（加白朮、山藥）", betterTreatment: "拔罐（罐印淡紅）",
    better: "濕排了大半，脈不濡了，這次健脾鞏固。",
    herbs: [{ name: "藿香", grams: 10, color: "#61805a" }, { name: "佩蘭", grams: 10, color: "#7d9b76" }, { name: "茯苓", grams: 15, color: "#f2ead8" }, { name: "薏苡仁", grams: 20, color: "#e8dcc0" }, { name: "陳皮", grams: 9, color: "#d98a3d" }],
    betterHerbs: [{ name: "茯苓", grams: 12, color: "#f2ead8" }, { name: "白朮", grams: 12, color: "#e0cfa8" }, { name: "山藥", grams: 15, color: "#f5eedd" }, { name: "薏苡仁", grams: 15, color: "#e8dcc0" }, { name: "陳皮", grams: 6, color: "#d98a3d" }],
  }),
  newPatient({
    name: "小敏", packet: "黃紙藥包", packetColor: "#f3d48a", fee: 89,
    constitution: "心脾兩虛體質", symptoms: "失眠多夢、健忘、食慾差", pulse: "脈細弱，舌淡苔薄", formula: "歸脾安神方", treatment: "針灸（神門、內關、足三里）",
    betterConstitution: "心脾漸復，睡眠改善", betterSymptoms: "睡得沉，記性好了", betterPulse: "脈細轉緩有力，舌色淡紅",
    betterFormula: "養心健脾方（加酸棗仁、遠志）", betterTreatment: "艾灸神門、足三里",
    better: "心脾養回來了，脈穩了，這次安神加健脾。",
    herbs: [{ name: "黨參", grams: 15, color: "#c8a165" }, { name: "黃芪", grams: 15, color: "#d9b07c" }, { name: "酸棗仁", grams: 12, color: "#8a5a3c" }, { name: "龍眼肉", grams: 10, color: "#a9743f" }, { name: "茯苓", grams: 12, color: "#f2ead8" }],
    betterHerbs: [{ name: "黨參", grams: 12, color: "#c8a165" }, { name: "酸棗仁", grams: 10, color: "#8a5a3c" }, { name: "遠志", grams: 6, color: "#8a6b3f" }, { name: "山藥", grams: 15, color: "#f5eedd" }, { name: "大棗", grams: 5, color: "#8e2f2f" }],
  }),
];
/** Everyone who can be on the waiting list, in joining order. */
export const TCM_POOL: readonly TcmPatient[] = [...TCM_PATIENTS, ...TCM_NEW_PATIENTS];
/** Visits in one course: 初診 → 複診好轉 → 鞏固複診 → 完全好結案. */
export const TCM_COURSE_VISITS = 3;
export const tcmCourseStage = (done: number): string =>
  done <= 0 ? "初診" : done === 1 ? "複診好轉" : done === 2 ? "鞏固複診" : "完全好結案";
