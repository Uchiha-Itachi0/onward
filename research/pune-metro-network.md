# Pune Metro network: research notes

Compiled 2026-12-05 for `pune-metro-network.json`. This covers the three lines in service: Purple, Aqua and Pink. Each line runs between its current termini. Stations on future extensions are excluded; they are listed at the end.

## Summary

| Line | id | Colour | Termini (route order) | Stations | Open | Not open |
|---|---|---|---|---|---|---|
| Purple Line (Line 1) | `purple` | `#903373` | PCMC to Swargate | 14 | 13 | Range Hills |
| Aqua Line (Line 2) | `aqua` | `#007cb0` | Vanaz to Ramwadi | 16 | 16 | none |
| Pink Line (Line 3) | `pink` | `#F91C91` | Maan to District Court | 23 | 19 | Baner Gaon, Baner Pashan Link Road, Bhosale Nagar, Shivaji Nagar |

That makes 53 line-stations and 51 unique station ids, because `district-court` and `shivaji-nagar` each appear on more than one line.

### Interchanges

- **District Court** (`district-court`) serves Purple, Aqua and Pink. It is the only interchange where all lines involved are open. Each line's record keeps that line's own platform coordinates from OSM. The three points are within about 200 m of each other: Purple is underground, Aqua is elevated, and Pink is an elevated station north of the other two.
- **Shivaji Nagar** (`shivaji-nagar`) serves Purple and Pink. The Purple station is open (underground). The Pink station is **not open yet**, with opening expected around January 2027. They are physically separate stations about 220 m apart, but Wikipedia counts them as one interchange. In the JSON, Purple's Shivaji Nagar is `open: true` with `interchange: ["pink"]`, and Pink's is `open: false`. An app should not offer this transfer until Pink's Shivaji Nagar opens.
- Interchanges with Indian Railways or bus stations are not in the JSON. Wikipedia lists railway interchanges at Kasarwadi, Dapodi, Khadki, Shivaji Nagar and Pune Railway Station, and a bus interchange at Swargate.

## Station names

- **Purple and Aqua:** names follow the station dropdown on Maha Metro's official fare chart page (https://www.punemetrorail.org/fare_chart.aspx). Maha Metro writes `S.N.D.T. College` and `R.T.O Pune`; the JSON uses `SNDT College` and `RTO Pune`, which is how Wikipedia and OSM write them. Several stations were renamed, so OSM and older articles still use old names:
  - Ideal Colony is now Paud Phata.
  - Nal Stop is now SNDT College.
  - Mangalwar Peth is now RTO Pune.
  - PMC Bhavan / Manapa is now PMC.
  - Civil Court is now District Court.
  - Budhwar Peth is now Kasba Peth.
  - Mandai is now Mahatma Phule Mandai.
  - Bhosari is now Nashik Phata (Bhosari).
  - PCMC Bhavan is now PCMC.
- **Range Hills** is missing from Maha Metro's fare-chart station list, and OSM tags it as an `inactive_stop`. Wikipedia lists it as under construction. Its name and coordinates come from Wikipedia and OSM.
- **Pink:** names follow the operator's station list at https://punerimetro.in/route/station-list (codes PMR 1 to PMR 23). Wikipedia uses slightly different forms, for example `Maan - MIDC Circle Phase-II`, `Hinjawadi Phase-II Circle-I` and `Bhosale Nagar - RBI`. Wikipedia and OSM call the last station "District Court"; the operator calls it "District Court, Pune", and older reports call it "Civil Court". The JSON uses `District Court` on all three lines. Some news articles use other names:
  - Pink's Shivaji Nagar is also called Simla Chowk or Mahabaleshwar Chowk.
  - Bhosale Nagar is also called RBI / Reserve Bank of India.
  - Each Hinjawadi station also has a sponsor name, such as Megapolis, Embassy Quadron, Infosys or Wipro.
- **Marathi names (`nameMr`)** come from Wikipedia's "List of Pune Metro stations" and the line pages; OSM `name:mr` agrees. For Balewadi High Street I used `बालेवाडी हाय स्ट्रीट`, which the Pink Line page and OSM use; the list page writes it without the space. Every station has a Marathi name, so none is null.

## Open / closed status (as of 2026-12-05)

- Purple: everything from PCMC to Swargate is open except Range Hills. Khadki opened on 21 Jun 2025.
- Aqua: all 16 stations are open; Yerwada was the last, on 21 Aug 2024.
- Pink: commercial service started on 4 Nov 2026 with 17 stations. Balewadi High Street and Balewadi Phata opened on 25 Nov 2026, which brings it to 19 of 23 per Free Press Journal on 1 Dec 2026. Four stations are still closed: Baner Gaon, Baner Pashan Link Road, Bhosale Nagar and Shivaji Nagar. They are expected "in phases by January 2027". This matches both Wikipedia's Pink Line table and the OSM route relation, which lists 19 stops and skips those four. Trains run through the closed stations without stopping.

## Coordinates

Every coordinate is an OSM metro `railway=station` node, fetched through Overpass on 2026-12-05 (OSM base timestamp 2026-12-04T19:38Z). Pune Railway Station comes from the centre of a station way. **No coordinates are estimated or interpolated.** I checked that every gap between neighbouring stations is between 0.3 and 3 km.

- The 10 Line 3 coordinates you gave match OSM exactly, with one exception. For Hinjawadi Phase 1 the OSM station node is 18.59097, 73.74630; you had 18.59091, 73.74677, about 50 m away, which is probably a platform or stop position. I used the station node.
- Pink's Shivaji Nagar and Bhosale Nagar nodes are tagged `construction=station`. Their positions are still the real station sites.
- Dapodi has two OSM nodes. I used the metro node at 18.58376, 73.83377, not the railway one.

## Fares

### Maha Metro (Purple + Aqua): **approximate slabs, not from an official notice**

The authoritative fare chart (punemetrorail.org/fare_chart.aspx) gives fares station by station, behind a reCAPTCHA, so I did not query it. Secondary sources disagree on the slabs:

| Source | Slabs |
|---|---|
| trackmymetro.com (updated 4 Dec 2026) | 0-2 km Rs 10, 2-4 Rs 15, 4-6 Rs 20, 6-8 Rs 25, >8 Rs 30 (also says max Rs 35) |
| yometro.com | 0-1 Rs 10, 1-2 Rs 15, 2-4 Rs 20, 4-8 Rs 25, 8-16 Rs 30, >16 Rs 35 |
| punekarnews (1 Nov 2026) | min Rs 10, 2-4 Rs 20, 4-8 Rs 25, 8-16 Rs 30, max Rs 35 |

None of these fits the known fares. I compared the Purple Line station-to-station fare matrix on Wikipedia (Pune Metro, section "Fares") against inter-station distances taken from the OSM coordinates, scaled about 1.08 to match the official 17.4 km route length. The slabs that fit are:

| Up to km | Fare (Rs) |
|---|---|
| 2 | 10 |
| 4 | 15 |
| 6 | 20 |
| 12 | 25 |
| 18 | 30 |
| beyond (`upToKm: 999`) | 35 |

These slabs reproduce the reported fares: PCMC to Swargate is Rs 30, Vanaz to Swargate Rs 25, Vanaz to Ramwadi Rs 30, and Ramwadi to Kasarwadi Rs 35. The boundary between Rs 25 and Rs 30 falls somewhere between about 11 and 12 km, so 12 km is approximate.

One reported fare does not fit: Ramwadi to Swargate, about 11-12 km, is reported as Rs 35 (Bridge Chronicle, Sep 2024). That suggests fares across an interchange may not be pure distance. **For exact fares, use Maha Metro's station-pair chart, not these slabs.** Smart-card (One Pune card) fares are about 10% lower.

### Pink Line: a separate operator, with its own fares

Line 3 is a PPP line. The concessionaire is Pune IT City Metro Rail Ltd (PITCMRL, Tata-Siemens), it runs under the "Puneri Metro" brand, and Keolis operates the trains under that concession. It does not use Maha Metro fares. The announced slabs are 0-2 km Rs 12, 2-4 Rs 25, 4-8 Rs 37, 8-12 Rs 43, 12-18 Rs 49, and over 18 km Rs 62. Source: punekarnews, 1 Nov 2026, https://www.punekarnews.in/?p=248319. Swarajya also reports a Rs 12 to Rs 62 range at launch.

The base fare is Rs 10 but is collected as Rs 12 after rounding. The structure is to be reviewed after six months. I found no evidence of integrated fares, so changing at District Court means buying a separate ticket. Pink fares are in `fares.pinkLine`, an extra key beyond the requested shape.

## Frequency and hours

**Maha Metro (Purple + Aqua):** first train 06:00, last train 23:00 daily. The last train moved from 22:00 to 23:00 from late January 2025, per Free Press Journal. One June 2026 property blog still says 22:00, which looks stale.

- Peak hours are 08:00-11:00 and 16:00-20:00.
- The peak headway was 7 min in 2024 and 6 min from 15 Aug 2025.
- Wikipedia's line table and punekarnews (4 Oct 2026) give about 5 min. Ganeshotsav 2026 ran 5 min temporarily, from a 6 min base.
- I used peak 5 and off-peak 10. **Peak could be 5 or 6 min right now.**
- The official timetable PDFs on punemetrorail.org are from 2023 (10:00-20:00) and are outdated.

**Pink Line:** first train 06:00 from both ends. The last train leaves Maan at 22:30 and District Court at 23:40 (trak.in on 1 Nov 2026; Free Press Journal on 7 Nov 2026). Headway at launch was 6 min peak and 12 min off-peak. On 23 Nov 2026 punekarnews reported 5 min peak and 8 min off-peak, which I used. The JSON's `frequency.pinkLine.lastTrain` is 23:40, the later of the two last trains.

## Uncertain items

1. **Maha Metro fare slabs are reconstructed, not official** (see Fares). This is the weakest part of the file.
2. **Maha Metro peak headway** is 5 or 6 min.
3. **Pink Line frequency** of 5/8 comes from a single report (23 Nov 2026). Launch reports said 6/12.
4. **Shivaji Nagar** is two physically separate stations modelled as one interchange id, and the Pink side is not open.
5. **District Court** shares one id across three separate platforms, each with its own coordinates.
6. **Pink Line colour.** The Wikipedia adjacent-stations module and the OSM route relation both use `#F91C91`. The Pink Line page's infobox uses `#E7449A`. I used `#F91C91`.
7. **Opening dates for the four closed Pink stations** are only "by January 2027". Check before shipping.
8. **Some news reports from 1 Nov 2026 name the six stations closed at launch inconsistently.** Swarajya lists "Laxmi Nagar", probably Balewadi High Street, and "Reserve Bank of India", meaning Bhosale Nagar. The 4 still closed are confirmed by Wikipedia, OSM and the "19 operational" count.

No stations were invented, and no coordinates were estimated.

## Excluded: under construction or approved extensions

These stations are not in the JSON because they lie beyond the current termini. Source: Wikipedia line pages and the List of Pune Metro stations.

- **Purple, north of PCMC:** Chinchwad, Akurdi, Nigdi, Bhakti Shakti (under construction).
- **Purple, south of Swargate:** Market Yard, Bibwewadi, Padmavati, Balaji Nagar, Katraj (underground, under construction).
- **Aqua, west of Vanaz (Line 2A):** Kothrud Bus Depot, Chandni Chowk.
- **Aqua, east of Ramwadi (Line 2B):** Viman Nagar, Somnath Nagar, Kharadi Bypass, Tulja Bhavani Nagar, Ubale Nagar, Upper Kharadi Road, Wagheshwar Temple, Wagholi, plus Bakori Phata, Siddharth Nagar and Vithalwadi per the station list.

## Sources

- Wikipedia raw wikitext, fetched 2026-12-05:
  - Module:Adjacent_stations/Pune_Metro (colours and termini)
  - Purple Line (Pune Metro)
  - Aqua Line (Pune Metro)
  - Pink Line (Pune Metro) ("Line 3 (Pune Metro)" redirects here)
  - List of Pune Metro stations
  - Pune Metro (fare matrix and line frequency table)
- Maha Metro fare chart page, used for official station names: https://www.punemetrorail.org/fare_chart.aspx
- Puneri Metro station list (Line 3 official names and order): https://punerimetro.in/route/station-list
- OpenStreetMap via Overpass API (https://overpass-api.de/api/interpreter):
  - station nodes in bbox 18.45,73.65,18.68,73.95
  - route relations 13916710 (Aqua), 13917123 (Purple), 21872220 (Pink)
- Free Press Journal, 1 Dec 2026, "19 stations now operational, 4 await opening": https://www.freepressjournal.in/pune/pune-metro-line-3-crosses-11-lakh-journeys-19-stations-now-operational-4-await-opening
- Punekarnews, 23 Nov 2026 (Pink frequency 5/8): https://www.punekarnews.in/?p=249650
- Punekarnews, 31 Oct 2026 (17 opening stations and 6 closed): https://www.punekarnews.in/?p=248292
- Punekarnews, 1 Nov 2026 (Line 3 fare slabs): https://www.punekarnews.in/?p=248319
- Swarajya, 1 Nov 2026 (Rs 12-62, 6/12 min, 06:00-23:40): https://swarajyamag.com/news-brief/punes-pink-line-metro-launches-4th-november-17-stations-ready-fares-range-from-12-to-62
- trak.in, 1 Nov 2026 (Line 3 first and last trains): https://trak.in/stories/hinjewadi-metro-starts-6am-on-november-4th-6-stations-are-still-closed-hinjewadi-to-shivajinagar-metro-opens/
- Free Press Journal, 7 Nov 2026 (Line 3 regular last trains): https://www.freepressjournal.in/pune/pune-metro-line-3-diwali-timings-changed-for-nov-8-check-last-trains-from-hinjawadi-shivajinagar
- Punekarnews, 4 Oct 2026 (Maha Metro ~5 min headway): https://www.punekarnews.in/?p=246297
- Free Press Journal, Aug 2025 (6 min peak, peak windows): https://www.freepressjournal.in/pune/good-news-for-punekars-pune-metro-to-run-every-6-minutes-during-peak-hours-from-august-15
- Free Press Journal, Jan 2025 (service to 11 pm): https://www.freepressjournal.in/amp/pune/good-news-for-punekars-starting-january-26-pune-metro-to-run-until-11-pm-following-demand-from-commuters
- The Bridge Chronicle, 28 Sep 2024 (PCMC-Swargate Rs 30, Vanaz-Swargate Rs 25, Ramwadi-Swargate Rs 35): https://www.thebridgechronicle.com/news/pune-metro-offers-30-travel-from-pimpri-chinchwad-to-swargate-35-for-ramwadi-to-swargate
- trackmymetro.com: https://trackmymetro.com/pune-metro
- yometro.com: https://yometro.com/pune-metro-fare
