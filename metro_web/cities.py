"""城市清单：bbox 为 (south, west, north, east)，只取主城区范围，避免把市域铁路算进来。"""

CITIES = [
    dict(id="moscow",      cn="莫斯科",   en="Moscow",        bbox=(55.50, 37.18, 55.95, 37.95)),
    dict(id="stpetersburg", cn="圣彼得堡", en="Saint Petersburg", bbox=(59.80, 30.15, 60.10, 30.55)),
    dict(id="beijing",     cn="北京",     en="Beijing",       bbox=(39.70, 116.15, 40.10, 116.65)),
    dict(id="shanghai",    cn="上海",     en="Shanghai",      bbox=(31.05, 121.20, 31.40, 121.70)),
    dict(id="guangzhou",   cn="广州",     en="Guangzhou",     bbox=(22.95, 113.10, 23.35, 113.50)),
    dict(id="shenzhen",    cn="深圳",     en="Shenzhen",      bbox=(22.45, 113.85, 22.80, 114.25)),
    dict(id="chengdu",     cn="成都",     en="Chengdu",       bbox=(30.50, 103.90, 30.80, 104.25)),
    dict(id="hongkong",    cn="香港",     en="Hong Kong",     bbox=(22.20, 113.85, 22.50, 114.40)),
    dict(id="tokyo",       cn="东京",     en="Tokyo",         bbox=(35.55, 139.55, 35.85, 139.90)),
    dict(id="seoul",       cn="首尔",     en="Seoul",         bbox=(37.42, 126.80, 37.65, 127.15)),
    dict(id="singapore",   cn="新加坡",   en="Singapore",     bbox=(1.24, 103.72, 1.44, 103.92)),
    dict(id="delhi",       cn="德里",     en="Delhi",         bbox=(28.45, 76.95, 28.80, 77.40)),
    dict(id="dubai",       cn="迪拜",     en="Dubai",         bbox=(25.10, 55.10, 25.30, 55.40)),
    dict(id="istanbul",    cn="伊斯坦布尔", en="Istanbul",     bbox=(40.95, 28.80, 41.15, 29.15)),
    dict(id="london",      cn="伦敦",     en="London",        bbox=(51.40, -0.30, 51.60, 0.10)),
    dict(id="paris",       cn="巴黎",     en="Paris",         bbox=(48.78, 2.20, 48.95, 2.48)),
    dict(id="berlin",      cn="柏林",     en="Berlin",        bbox=(52.42, 13.20, 52.62, 13.60)),
    dict(id="madrid",      cn="马德里",   en="Madrid",        bbox=(40.32, -3.85, 40.55, -3.50)),
    dict(id="barcelona",   cn="巴塞罗那", en="Barcelona",     bbox=(41.30, 2.00, 41.50, 2.28)),
    dict(id="rome",        cn="罗马",     en="Rome",          bbox=(41.78, 12.35, 42.00, 12.65)),
    dict(id="amsterdam",   cn="阿姆斯特丹", en="Amsterdam",   bbox=(52.30, 4.75, 52.42, 5.00)),
    dict(id="newyork",     cn="纽约",     en="New York",      bbox=(40.60, -74.10, 40.90, -73.75)),
    dict(id="chicago",     cn="芝加哥",   en="Chicago",       bbox=(41.80, -87.80, 42.00, -87.55)),
    dict(id="mexicocity",  cn="墨西哥城", en="Mexico City",   bbox=(19.25, -99.30, 19.55, -98.90)),
    dict(id="saopaulo",    cn="圣保罗",   en="Sao Paulo",     bbox=(-23.70, -46.80, -23.45, -46.45)),
    dict(id="buenosaires", cn="布宜诺斯艾利斯", en="Buenos Aires", bbox=(-34.70, -58.55, -34.50, -58.30)),
    dict(id="cairo",       cn="开罗",     en="Cairo",         bbox=(29.95, 31.15, 30.15, 31.40)),
    dict(id="sydney",      cn="悉尼",     en="Sydney",        bbox=(-33.95, 150.95, -33.75, 151.25)),
    dict(id="melbourne",   cn="墨尔本",   en="Melbourne",     bbox=(-37.90, 144.85, -37.70, 145.10)),
]

PILOT = ["moscow", "beijing", "shanghai", "madrid", "paris", "tokyo",
         "london", "newyork", "berlin", "mexicocity", "seoul", "singapore"]

BY_ID = {c["id"]: c for c in CITIES}