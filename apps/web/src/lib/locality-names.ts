import type { Locality } from "./movely-api";
import { UI_LOCALE } from "./locale";

// Common spellings keyed by the public locality catalog. The API still receives the official code.
const names: Record<string, [string, string]> = {
  "70": ["Ashdod", "Ашдод"], "246": ["Netivot", "Нетивот"], "1031": ["Sderot", "Сдерот"],
  "1034": ["Kiryat Malakhi", "Кирьят-Малахи"], "1061": ["Nof HaGalil", "Ноф-ха-Галиль"],
  "1139": ["Karmiel", "Кармиэль"], "1200": ["Modiin-Maccabim-Reut", "Модиин-Маккабим-Реут"],
  "2200": ["Dimona", "Димона"], "2300": ["Kiryat Tivon", "Кирьят-Тивон"], "2600": ["Eilat", "Эйлат"],
  "2610": ["Beit Shemesh", "Бейт-Шемеш"], "2620": ["Kiryat Ono", "Кирьят-Оно"],
  "2630": ["Kiryat Gat", "Кирьят-Гат"], "2800": ["Kiryat Shmona", "Кирьят-Шмона"],
  "3000": ["Jerusalem", "Иерусалим"], "3570": ["Ariel", "Ариэль"], "3797": ["Modiin Illit", "Модиин-Илит"],
  "4000": ["Haifa", "Хайфа"], "5000": ["Tel Aviv-Yafo", "Тель-Авив-Яффо"],
  "6100": ["Bnei Brak", "Бней-Брак"], "6200": ["Bat Yam", "Бат-Ям"], "6300": ["Givatayim", "Гиватаим"],
  "6400": ["Herzliya", "Герцлия"], "6500": ["Hadera", "Хадера"], "6600": ["Holon", "Холон"],
  "6700": ["Tiberias", "Тверия"], "6800": ["Kiryat Ata", "Кирьят-Ата"], "6900": ["Kfar Saba", "Кфар-Саба"],
  "7000": ["Lod", "Лод"], "7100": ["Ashkelon", "Ашкелон"], "7300": ["Nazareth", "Назарет"],
  "7400": ["Netanya", "Нетания"], "7600": ["Akko", "Акко"], "7700": ["Afula", "Афула"],
  "7900": ["Petah Tikva", "Петах-Тиква"], "8000": ["Safed", "Цфат"], "8200": ["Kiryat Motzkin", "Кирьят-Моцкин"],
  "8300": ["Rishon LeZion", "Ришон-ле-Цион"], "8400": ["Rehovot", "Реховот"], "8500": ["Ramla", "Рамла"],
  "8600": ["Ramat Gan", "Рамат-Ган"], "8700": ["Raanana", "Раанана"], "9000": ["Beer Sheva", "Беэр-Шева"],
  "9100": ["Nahariya", "Нагария"], "9500": ["Kiryat Bialik", "Кирьят-Бялик"], "9600": ["Kiryat Yam", "Кирьят-Ям"],
};

export function localityLabel(place: Locality, language: string = UI_LOCALE) {
  const pair = names[place.code];
  return !pair || language === "he" ? place.name : pair[language === "ru" ? 1 : 0] + " · " + place.name;
}

function searchable(value: string) {
  return value.toLowerCase().replace(/[\s'’"\-־]/g, "");
}

export function matchesLocality(place: Locality, search: string) {
  const term = searchable(search);
  return !term || [place.name, place.code, ...(names[place.code] ?? [])].some(name => searchable(name).includes(term));
}
