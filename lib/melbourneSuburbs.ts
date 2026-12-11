/**
 * Every suburb of Greater Melbourne (all 31 metro councils, Mornington
 * Peninsula and Yarra Ranges included) with its postcode, grouped by region.
 * Powers the pickup / drop-off autocomplete in the CRM.
 *
 * Compact form: "Name postcode" entries separated by ";".
 */
const REGIONS: Record<string, string> = {
  "Inner Melbourne":
    "Melbourne 3000;Carlton 3053;Carlton North 3054;Princes Hill 3054;Docklands 3008;East Melbourne 3002;West Melbourne 3003;North Melbourne 3051;Parkville 3052;Southbank 3006;South Wharf 3006;Flemington 3031;Kensington 3031;Port Melbourne 3207;South Melbourne 3205;Albert Park 3206;Middle Park 3206;St Kilda 3182;St Kilda West 3182;St Kilda East 3183;Balaclava 3183;Elwood 3184;Ripponlea 3185;Windsor 3181;Prahran 3181;South Yarra 3141;Toorak 3142;Armadale 3143;Malvern 3144;Kooyong 3144;Malvern East 3145;Glen Iris 3146;Abbotsford 3067;Burnley 3121;Cremorne 3121;Richmond 3121;Collingwood 3066;Fitzroy 3065;Fitzroy North 3068;Clifton Hill 3068;Alphington 3078;Fairfield 3078",
  "Inner North":
    "Brunswick 3056;Brunswick East 3057;Brunswick West 3055;Coburg 3058;Coburg North 3058;Pascoe Vale 3044;Pascoe Vale South 3044;Oak Park 3046;Glenroy 3046;Hadfield 3046;Fawkner 3060;Gowanbrae 3043;Northcote 3070;Thornbury 3071;Preston 3072;Reservoir 3073;Kingsbury 3083;Bundoora 3083;Macleod 3085",
  "North-East":
    "Ivanhoe 3079;Ivanhoe East 3079;Eaglemont 3084;Heidelberg 3084;Rosanna 3084;Viewbank 3084;Heidelberg Heights 3081;Heidelberg West 3081;Bellfield 3081;Lower Plenty 3093;Montmorency 3094;Briar Hill 3088;Greensborough 3088;St Helena 3088;Watsonia 3087;Watsonia North 3087;Yallambie 3085;Eltham 3095;Eltham North 3095;Research 3095;Diamond Creek 3089;Wattle Glen 3096;Hurstbridge 3099;Plenty 3090;Yarrambat 3091;Kangaroo Ground 3097;St Andrews 3761",
  "Northern Suburbs":
    "Thomastown 3074;Lalor 3075;Epping 3076;Mill Park 3082;South Morang 3752;Mernda 3754;Doreen 3754;Wollert 3750;Donnybrook 3064;Mickleham 3064;Kalkallo 3064;Craigieburn 3064;Roxburgh Park 3064;Greenvale 3059;Campbellfield 3061;Somerton 3062;Broadmeadows 3047;Dallas 3047;Jacana 3047;Coolaroo 3048;Meadow Heights 3048;Westmeadows 3049;Attwood 3049;Gladstone Park 3043;Tullamarine 3043;Sunbury 3429;Diggers Rest 3427",
  "North-West":
    "Moonee Ponds 3039;Ascot Vale 3032;Travancore 3032;Maribyrnong 3032;Essendon 3040;Essendon West 3040;Aberfeldie 3040;Essendon North 3041;Strathmore 3041;Strathmore Heights 3041;Airport West 3042;Niddrie 3042;Keilor Park 3042;Keilor East 3033;Avondale Heights 3034;Keilor 3036;Keilor North 3036;Keilor Downs 3038;Keilor Lodge 3038;Taylors Lakes 3038;St Albans 3021;Kings Park 3021;Kealba 3021;Delahey 3037;Sydenham 3037;Hillside 3037;Taylors Hill 3037",
  "Western Suburbs":
    "Footscray 3011;Seddon 3011;Yarraville 3013;Kingsville 3012;West Footscray 3012;Maidstone 3012;Tottenham 3012;Brooklyn 3012;Braybrook 3019;Sunshine 3020;Sunshine North 3020;Sunshine West 3020;Albion 3020;Ardeer 3022;Deer Park 3023;Cairnlea 3023;Caroline Springs 3023;Burnside 3023;Burnside Heights 3023;Derrimut 3026;Laverton North 3026;Williamstown 3016;Williamstown North 3016;Newport 3015;Spotswood 3015;South Kingsville 3015;Altona 3018;Seaholme 3018;Altona North 3025;Altona Meadows 3028;Seabrook 3028;Laverton 3028",
  "Wyndham & Melton":
    "Williams Landing 3027;Point Cook 3030;Werribee 3030;Werribee South 3030;Hoppers Crossing 3029;Tarneit 3029;Truganina 3029;Wyndham Vale 3024;Manor Lakes 3024;Mambourin 3024;Little River 3211;Melton 3337;Melton West 3337;Kurunjang 3337;Melton South 3338;Brookfield 3338;Cobblebank 3338;Strathtulloh 3338;Weir Views 3338;Eynesbury 3338;Rockbank 3335;Plumpton 3335;Fraser Rise 3336;Aintree 3336;Deanside 3336",
  "Eastern Suburbs":
    "Hawthorn 3122;Hawthorn East 3123;Kew 3101;Kew East 3102;Camberwell 3124;Burwood 3125;Canterbury 3126;Surrey Hills 3127;Mont Albert 3127;Mont Albert North 3129;Balwyn 3103;Deepdene 3103;Balwyn North 3104;Ashburton 3147;Ashwood 3147;Chadstone 3148;Box Hill 3128;Box Hill South 3128;Box Hill North 3129;Blackburn 3130;Blackburn North 3130;Blackburn South 3130;Forest Hill 3131;Nunawading 3131;Mitcham 3132;Vermont 3133;Vermont South 3133;Burwood East 3151;Bulleen 3105;Templestowe 3106;Templestowe Lower 3107;Doncaster 3108;Doncaster East 3109;Donvale 3111;Park Orchards 3114;Warrandyte 3113;Warrandyte South 3134;Wonga Park 3115",
  "Outer East":
    "Ringwood 3134;Ringwood North 3134;Warranwood 3134;Ringwood East 3135;Heathmont 3135;Croydon 3136;Croydon Hills 3136;Croydon North 3136;Croydon South 3136;Kilsyth 3137;Kilsyth South 3137;Mooroolbark 3138;Chirnside Park 3116;Lilydale 3140;Bayswater 3153;Bayswater North 3153;The Basin 3154;Boronia 3155;Ferntree Gully 3156;Upper Ferntree Gully 3156;Lysterfield 3156;Wantirna 3152;Wantirna South 3152;Knoxfield 3180;Scoresby 3179;Rowville 3178",
  "Yarra Ranges & Dandenongs":
    "Montrose 3765;Mount Evelyn 3796;Coldstream 3770;Yarra Glen 3775;Healesville 3777;Seville 3139;Wandin North 3139;Yarra Junction 3797;Warburton 3799;Upwey 3158;Tecoma 3160;Belgrave 3160;Monbulk 3793;Olinda 3788;Emerald 3782;Cockatoo 3781;Gembrook 3783",
  "South-East":
    "Glen Waverley 3150;Wheelers Hill 3150;Mount Waverley 3149;Mulgrave 3170;Clayton 3168;Notting Hill 3168;Clayton South 3169;Clarinda 3169;Oakleigh 3166;Oakleigh East 3166;Huntingdale 3166;Hughesdale 3166;Oakleigh South 3167;Caulfield 3162;Caulfield South 3162;Caulfield North 3161;Caulfield East 3145;Elsternwick 3185;Gardenvale 3185;Carnegie 3163;Murrumbeena 3163;Glen Huntly 3163;Ormond 3204;McKinnon 3204;Bentleigh 3204;Bentleigh East 3165;Dandenong 3175;Dandenong North 3175;Dandenong South 3175;Bangholme 3175;Springvale 3171;Springvale South 3172;Dingley Village 3172;Noble Park 3174;Noble Park North 3174;Keysborough 3173;Doveton 3177;Eumemmerring 3177",
  "Bayside":
    "Brighton 3186;Brighton East 3187;Hampton 3188;Hampton East 3188;Sandringham 3191;Cheltenham 3192;Black Rock 3193;Beaumaris 3193;Highett 3190;Moorabbin 3189;Heatherton 3202;Mentone 3194;Parkdale 3195;Mordialloc 3195;Aspendale 3195;Aspendale Gardens 3195;Braeside 3195;Waterways 3195;Edithvale 3196;Chelsea 3196;Chelsea Heights 3196;Bonbeach 3196;Carrum 3197;Patterson Lakes 3197",
  "Casey & Cardinia":
    "Endeavour Hills 3802;Hallam 3803;Narre Warren North 3804;Narre Warren 3805;Narre Warren South 3805;Berwick 3806;Harkaway 3806;Beaconsfield 3807;Upper Beaconsfield 3808;Officer 3809;Pakenham 3810;Hampton Park 3976;Lynbrook 3975;Lyndhurst 3975;Cranbourne 3977;Cranbourne East 3977;Cranbourne North 3977;Cranbourne South 3977;Cranbourne West 3977;Botanic Ridge 3977;Clyde 3978;Clyde North 3978;Koo Wee Rup 3981",
  "Frankston & Peninsula":
    "Seaford 3198;Frankston 3199;Frankston South 3199;Karingal 3199;Frankston North 3200;Carrum Downs 3201;Skye 3977;Sandhurst 3977;Langwarrin 3910;Somerville 3912;Tyabb 3913;Hastings 3915;Crib Point 3919;Balnarring 3926;Flinders 3929;Mount Eliza 3930;Mornington 3931;Mount Martha 3934;Dromana 3936;Safety Beach 3936;Red Hill 3937;Rosebud 3939;Capel Sound 3940;Rye 3941;Blairgowrie 3942;Sorrento 3943;Portsea 3944",
};

export type Suburb = { name: string; postcode: string; region: string; label: string };

export const MELBOURNE_SUBURBS: Suburb[] = Object.entries(REGIONS).flatMap(([region, list]) =>
  list.split(";").map((entry) => {
    const i = entry.lastIndexOf(" ");
    const name = entry.slice(0, i);
    const postcode = entry.slice(i + 1);
    return { name, postcode, region, label: `${name} VIC ${postcode}` };
  }),
);

/**
 * Suggestions for what has been typed so far: name starts-with first, then a
 * word inside the name ("waverley" → Glen Waverley), then postcode matches.
 */
export function searchSuburbs(query: string, limit = 8): Suburb[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return [];
  const starts: Suburb[] = [];
  const word: Suburb[] = [];
  const post: Suburb[] = [];
  for (const s of MELBOURNE_SUBURBS) {
    const n = s.name.toLowerCase();
    if (n.startsWith(q) || s.label.toLowerCase().startsWith(q)) starts.push(s);
    else if (n.includes(` ${q}`)) word.push(s);
    else if (/^\d+$/.test(q) && s.postcode.startsWith(q)) post.push(s);
  }
  const byName = (a: Suburb, b: Suburb) => a.name.localeCompare(b.name);
  return [...starts.sort(byName), ...word.sort(byName), ...post.sort(byName)].slice(0, limit);
}
