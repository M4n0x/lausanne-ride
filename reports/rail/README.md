# Rail layer — QA material

Screenshots (`shots/`), photo | game sheets (`pairs.png` station, `pairs-trains.png` rolling stock), the pipeline
plan (`plan.png`, `plan-east.png`), `pipeline.json` stats and robot runs (`robot-before/`: rail colliders moved
aside, `robot-after/`).

## Reference photos (`ref/`, not redistributed)

Downloaded once (1280 px) from Wikimedia Commons for side-by-side comparison only; nothing from them is used in
the game (liveries, lettering and the Swiss-cross square are drawn by our own code in `src/world/rail/livery.js`).
Authors and licences are on each file page. `ref/` should stay out of git (see the final report).

| local file | Commons file page |
|---|---|
| st-2015-11.jpg | https://commons.wikimedia.org/wiki/File:Gare_de_lausanne_-_novembre_2015_%2811%29.jpg |
| st-2015-13.jpg | https://commons.wikimedia.org/wiki/File:Gare_de_lausanne_-_novembre_2015_%2813%29.jpg |
| st-2015-8.jpg | https://commons.wikimedia.org/wiki/File:Gare_de_lausanne_-_novembre_2015_%288%29.jpg |
| st-2022-08.jpg | https://commons.wikimedia.org/wiki/File:2022_travaux_gare_de_Lausanne_08.jpg |
| st-2022-11.jpg | https://commons.wikimedia.org/wiki/File:2022_travaux_gare_de_Lausanne_11.jpg |
| st-2022-14.jpg | https://commons.wikimedia.org/wiki/File:2022_travaux_gare_de_Lausanne_14.jpg |
| st-2026-2.jpg | https://commons.wikimedia.org/wiki/File:Lausanne_station_2026_2.jpg |
| st-2026-3.jpg | https://commons.wikimedia.org/wiki/File:Lausanne_station_2026_3.jpg |
| st-2026-4.jpg | https://commons.wikimedia.org/wiki/File:Lausanne_station_2026_4.jpg |
| st-alps.jpg | https://commons.wikimedia.org/wiki/File:Lausanne_station_and_the_Alps.jpg |
| st-bahnhof.jpg | https://commons.wikimedia.org/wiki/File:Bahnhof_Lausanne.JPG |
| st-canopy.jpg | https://commons.wikimedia.org/wiki/File:Perrondach_Bahnhof_Lausanne.jpg |
| st-depart-ir.jpg | https://commons.wikimedia.org/wiki/File:Depart-ir-sion-pointe-lausanne2.jpg |
| st-exit-east.jpg | https://commons.wikimedia.org/wiki/File:Sortie-gare-lausanne-vers-bern-brigue-voies-3-4-5.jpg |
| st-from-west.jpg | https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne%2C_depuis_l%27ouest.JPG |
| st-ir1927.jpg | https://commons.wikimedia.org/wiki/File:9_IR1927_Lausanne_290816.jpg |
| st-panoramio.jpg | https://commons.wikimedia.org/wiki/File:Lausanne_CFF_-_panoramio.jpg |
| st-tracks.jpg | https://commons.wikimedia.org/wiki/File:Voies_gare_Lausanne%2C_VD_-_CH.jpg |
| st-voie9.jpg | https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne_en_travaux-voie_9-01.jpg |
| tr-502-altdorf.jpg | https://commons.wikimedia.org/wiki/File:FFS_RABe_502_227_Altdorf_UR_230624_IC_10684_Lg-Bs.jpg |
| tr-502-geneve.jpg | https://commons.wikimedia.org/wiki/File:502224_-_Gen%C3%A8ve-Cornavin.jpg |
| tr-502-ic1.jpg | https://commons.wikimedia.org/wiki/File:Arrivee-twindexx-swiss-express-ic1-geneve.jpg |
| tr-502-oster.jpg | https://commons.wikimedia.org/wiki/File:FFS_RABe_502_203_Ostermundigen_041216.jpg |
| tr-511-geneve.jpg | https://commons.wikimedia.org/wiki/File:511112_-_Gen%C3%A8ve-Cornavin.jpg |
| tr-511-geneve2.jpg | https://commons.wikimedia.org/wiki/File:06.06.23_Gen%C3%A8ve_511026_%2852968872439%29.jpg |
| tr-523-malley.jpg | https://commons.wikimedia.org/wiki/File:Croisement_RABe523_Halte_Prilly-Malley_30.06.2012.jpg |
| tr-523-vevey.jpg | https://commons.wikimedia.org/wiki/File:FFS_RABe_523_024_Vevey_121111.jpg |
| tr-523-yverdon.jpg | https://commons.wikimedia.org/wiki/File:Bahnhof_Yverdon-les-Bains_mit_SBB_RABe_523_109_%282026%29.jpg |
| tr-ic2000-bt-re460.jpg | https://commons.wikimedia.org/wiki/File:FFS_Bt_508526-94906-2_Re_460055-7_Lausanne_010610.jpg |
| tr-lausanne-olympic.jpg | https://commons.wikimedia.org/wiki/File:Lok_Swiss_Olympic_Team_at_Lausanne_Station_CH.jpg |
| tr-lyria-geneve.jpg | https://commons.wikimedia.org/wiki/File:TGV_Lyria_Euroduplex_at_Gen%C3%A8ve-Cornavin.jpg |
| tr-lyria-paris.jpg | https://commons.wikimedia.org/wiki/File:Paris-Gare-de-Lyon_%E2%80%93_TGV_2N2_Lyria.jpg |
| tr-lyria-zurich.jpg | https://commons.wikimedia.org/wiki/File:TGV_Lyria_4721_in_Z%C3%BCrich_HB.jpg |
| tr-re460-ic.jpg | https://commons.wikimedia.org/wiki/File:17_FFS_460_050-8_Allmendingen_b_B_200617_IC828.jpg |
| tr-re460-ic2.jpg | https://commons.wikimedia.org/wiki/File:13_FFS_460_032_Allmendingen_b_B_200617_IC_1082.jpg |
| tr-re460-lausanne.jpg | https://commons.wikimedia.org/wiki/File:FFS_Re_460_105-0_Lausanne_230711.jpg |
| tr-tgv-lausanne.jpg | https://commons.wikimedia.org/wiki/File:TGV_in_Lausanne_CFF.jpg |
