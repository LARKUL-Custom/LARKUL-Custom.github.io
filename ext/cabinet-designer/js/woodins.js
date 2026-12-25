/* ---------- Wood inserts: Hardware Resources and Rev-A-Shelf (Ayden 2026-12-14) ----------
   Ayden: "when you implement these to the cabinet designer we need the models and cost" and "add them to the hardware
   library". Every size is its own product in Libraries › Inserts, folder "Wood inserts", with its part #, supplier and
   Ayden's cost (price). The same pieces the website's estimator offers (website part 9, DESIGNER.INSIDE).
   - Hardware Resources: their own brand (HR does not sell Rev-A-Shelf). Cost = list (list) x 0.51, the Snow Mountain
     dealer price seen 2026-12-09 (about 51% of list). CONFIRM per item.
   - Rev-A-Shelf, bought from Wurth Louis (Wurth item # = RV + part #). Cost = Ayden's own price read from his Wurth
     login 2026-12-14 (1-piece price; Wurth gives less at 20+ and 40+).
   kind drawerins (new): sits in a drawer box. Drop it on a drawer in the cabinet editor; it rides in that drawer in 3D.
   model: how it is drawn in 3D (woodIns3d below). minW: drawer inserts = smallest cabinet width; others = opening width. */
const WOOD_INT_LIB = [
  // 0.64.655: upright tray dividers made in the shop, in a deep drawer (Argyle double oven tower). No price yet: Ayden types it.
  {"id":"shop-drw-traydiv","name":"Tray dividers in a drawer","kind":"drawerins","folder":"Wood inserts","part":"","price":"","minW":"","minH":"","minD":"","src":"Shop made","model":"traydiv"},
  {"id":"hrw-spo15","name":"HR spice tray insert, 15\" drawer","kind":"drawerins","folder":"Wood inserts","part":"SPO15-B18","price":66.27,"minW":18,"minH":"","minD":"","src":"Hardware Resources","model":"spice","confirm":1,"list":129.95},
  {"id":"hrw-spo24","name":"HR spice tray insert, 24\" drawer","kind":"drawerins","folder":"Wood inserts","part":"SPO24-B27","price":69.53,"minW":27,"minH":"","minD":"","src":"Hardware Resources","model":"spice","confirm":1,"list":136.34},
  {"id":"hrw-do15","name":"HR cutlery insert, 15\" drawer","kind":"drawerins","folder":"Wood inserts","part":"DO15A-B18","price":43.66,"minW":18,"minH":"","minD":"","src":"Hardware Resources","model":"cutlery","confirm":1,"list":85.61},
  {"id":"hrw-do21","name":"HR cutlery insert, 21\" drawer","kind":"drawerins","folder":"Wood inserts","part":"DO21A-B24","price":59.61,"minW":24,"minH":"","minD":"","src":"Hardware Resources","model":"cutlery","confirm":1,"list":116.88},
  {"id":"hrw-ko18","name":"HR knife block insert, 16\"","kind":"drawerins","folder":"Wood inserts","part":"KO18-B21","price":77.23,"minW":21,"minH":"","minD":"","src":"Hardware Resources","model":"knife","confirm":1,"list":151.44},
  {"id":"hrw-au021","name":"HR angled utensil insert, 19\"","kind":"drawerins","folder":"Wood inserts","part":"AU021-B24","price":69.53,"minW":24,"minH":"","minD":"","src":"Hardware Resources","model":"utility","confirm":1,"list":136.34},
  {"id":"hrw-peg9","name":"HR peg board drawer insert, 24-1/2\"","kind":"drawerins","folder":"Wood inserts","part":"PEG-9","price":77.83,"minW":27,"minH":"","minD":"","src":"Hardware Resources","model":"peg","confirm":1,"list":152.6},
  {"id":"hrw-peg12","name":"HR peg board drawer insert, 30-1/4\"","kind":"drawerins","folder":"Wood inserts","part":"PEG-12","price":92.86,"minW":33,"minH":"","minD":"","src":"Hardware Resources","model":"peg","confirm":1,"list":182.07},
  {"id":"hrw-peg16","name":"HR peg board drawer insert, 39-1/4\"","kind":"drawerins","folder":"Wood inserts","part":"PEG-16","price":120.83,"minW":42,"minH":"","minD":"","src":"Hardware Resources","model":"peg","confirm":1,"list":236.93},
  {"id":"hrw-can-tmsc-12","name":"HR wood top-mount trash pull-out, single (CAN-TMSC-12)","kind":"trash","folder":"Wood inserts","part":"CAN-TMSC-12","price":121.66,"minW":11.5,"minH":18.875,"minD":21.25,"src":"Hardware Resources","model":"woodtrash","confirm":1,"list":238.54},
  {"id":"hrw-can-tmsc-15","name":"HR wood top-mount trash pull-out, single (CAN-TMSC-15)","kind":"trash","folder":"Wood inserts","part":"CAN-TMSC-15","price":129.09,"minW":14.5,"minH":18.875,"minD":21.25,"src":"Hardware Resources","model":"woodtrash","confirm":1,"list":253.11},
  {"id":"hrw-can-tmdsc-15","name":"HR wood top-mount trash pull-out, double (CAN-TMDSC-15)","kind":"trash","folder":"Wood inserts","part":"CAN-TMDSC-15","price":129.95,"minW":14.5,"minH":18.875,"minD":21.25,"src":"Hardware Resources","model":"woodtrash","confirm":1,"list":254.8},
  {"id":"hrw-can-tmdsc-18","name":"HR wood top-mount trash pull-out, double (CAN-TMDSC-18)","kind":"trash","folder":"Wood inserts","part":"CAN-TMDSC-18","price":130.67,"minW":17.5,"minH":18.875,"minD":21.25,"src":"Hardware Resources","model":"woodtrash","confirm":1,"list":256.22},
  {"id":"hrw-can-tmdsc-21","name":"HR wood top-mount trash pull-out, double (CAN-TMDSC-21)","kind":"trash","folder":"Wood inserts","part":"CAN-TMDSC-21","price":143.17,"minW":20.5,"minH":18.875,"minD":21.25,"src":"Hardware Resources","model":"woodtrash","confirm":1,"list":280.73},
  {"id":"hrw-bpo2-5sc","name":"HR wood base pull-out organizer, 6\" opening (BPO2-5SC)","kind":"pullout","folder":"Wood inserts","part":"BPO2-5SC","price":179.45,"minW":6,"minH":22,"minD":"","src":"Hardware Resources","model":"woodpo","confirm":1,"list":351.86},
  {"id":"hrw-bpo2-8sc","name":"HR wood base pull-out organizer, 9\" opening (BPO2-8SC)","kind":"pullout","folder":"Wood inserts","part":"BPO2-8SC","price":216.38,"minW":9,"minH":22,"minD":"","src":"Hardware Resources","model":"woodpo","confirm":1,"list":424.28},
  {"id":"hrw-bpo2-11sc","name":"HR wood base pull-out organizer, 12\" opening (BPO2-11SC)","kind":"pullout","folder":"Wood inserts","part":"BPO2-11SC","price":246.8,"minW":12,"minH":22,"minD":"","src":"Hardware Resources","model":"woodpo","confirm":1,"list":483.92},
  {"id":"hrw-bpo2-14sc","name":"HR wood base pull-out organizer, 15\" opening (BPO2-14SC)","kind":"pullout","folder":"Wood inserts","part":"BPO2-14SC","price":301.55,"minW":15,"minH":22,"minD":"","src":"Hardware Resources","model":"woodpo","confirm":1,"list":591.27},
  {"id":"hrw-ubpo-5sc","name":"HR wood utensil bin pull-out, 6\" opening (UBPO-5SC)","kind":"pullout","folder":"Wood inserts","part":"UBPO-5SC","price":305.59,"minW":6,"minH":22,"minD":"","src":"Hardware Resources","model":"woodut","confirm":1,"list":599.19},
  {"id":"hrw-ubpo-8sc","name":"HR wood utensil bin pull-out, 9\" opening (UBPO-8SC)","kind":"pullout","folder":"Wood inserts","part":"UBPO-8SC","price":353.16,"minW":9,"minH":22,"minD":"","src":"Hardware Resources","model":"woodut","confirm":1,"list":692.48},
  {"id":"hrw-ppo2-548","name":"HR wood pantry pull-out, 6\" opening, 46-49\" tall (PPO2-548)","kind":"pullout","folder":"Wood inserts","part":"PPO2-548","price":485.29,"minW":6,"minH":46,"minD":"","src":"Hardware Resources","model":"pantry","confirm":1,"list":951.54},
  {"id":"hrw-ppo2-848","name":"HR wood pantry pull-out, 9\" opening, 46-49\" tall (PPO2-848)","kind":"pullout","folder":"Wood inserts","part":"PPO2-848","price":511.7,"minW":9,"minH":46,"minD":"","src":"Hardware Resources","model":"pantry","confirm":1,"list":1003.33},
  {"id":"hrw-ppo2-1148","name":"HR wood pantry pull-out, 12\" opening, 46-49\" tall (PPO2-1148)","kind":"pullout","folder":"Wood inserts","part":"PPO2-1148","price":564.11,"minW":12,"minH":46,"minD":"","src":"Hardware Resources","model":"pantry","confirm":1,"list":1106.09},
  {"id":"hrw-ppo2-1448","name":"HR wood pantry pull-out, 15\" opening, 46-49\" tall (PPO2-1448)","kind":"pullout","folder":"Wood inserts","part":"PPO2-1448","price":617.03,"minW":15,"minH":46,"minD":"","src":"Hardware Resources","model":"pantry","confirm":1,"list":1209.86},
  // 0.64.590 (Ayden 2026-12-18, Covered Bridge spice spot left of the range): Peg Board Filler Pullout, 6" (BFPOSS,
  // hardwareresources.com, list $533.94 on 2026-12-19): a stainless peg board with 12 pegs, 12 single and 6 double hooks on
  // 303FUSFT soft-close side mount slides, 23" deep, cabinet height, door mountable, fastened to the cabinet beside it.
  {"id":"hrw-bfposs-6","name":"HR peg board filler pull-out, 6\" (BFPOSS)","kind":"pullout","folder":"Wood inserts","part":"BFPOSS","price":272.31,"minW":6,"minH":22,"minD":"","src":"Hardware Resources","model":"pegfill","confirm":1,"list":533.94},
  {"id":"ras-4sdi-18","name":"Rev-A-Shelf 3-tier spice insert, 18\" cabinet (4SDI-18)","kind":"drawerins","folder":"Wood inserts","part":"4SDI-18","price":55.07,"minW":18,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"spice","note":"Your Wurth price 2026-12-14, item RV4SDI-18"},
  {"id":"ras-4sdi-24","name":"Rev-A-Shelf 3-tier spice insert, 24\" cabinet (4SDI-24)","kind":"drawerins","folder":"Wood inserts","part":"4SDI-24","price":75.24,"minW":24,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"spice","note":"Your Wurth price 2026-12-14, item RV4SDI-24"},
  {"id":"ras-4sdi-36-1","name":"Rev-A-Shelf 3-tier spice insert, 36\" cabinet (4SDI-36-1)","kind":"drawerins","folder":"Wood inserts","part":"4SDI-36-1","price":111.7,"minW":36,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"spice","note":"Your Wurth price 2026-12-14, item RV4SDI-36-1"},
  {"id":"ras-4wct-1","name":"Rev-A-Shelf cutlery tray, maple, 15\"+ cabinet (4WCT-1)","kind":"drawerins","folder":"Wood inserts","part":"4WCT-1","price":52.59,"minW":15,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"cutlery","note":"Your Wurth price 2026-12-14, item RV4WCT-1"},
  {"id":"ras-4wct-3","name":"Rev-A-Shelf cutlery tray, maple, 21\"+ cabinet (4WCT-3)","kind":"drawerins","folder":"Wood inserts","part":"4WCT-3","price":68.55,"minW":21,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"cutlery","note":"Your Wurth price 2026-12-14, item RV4WCT-3"},
  {"id":"ras-4wut-1","name":"Rev-A-Shelf utility tray, maple, 15\"+ cabinet (4WUT-1)","kind":"drawerins","folder":"Wood inserts","part":"4WUT-1","price":54.51,"minW":15,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"utility","note":"Your Wurth price 2026-12-14, item RV4WUT-1"},
  {"id":"ras-4wut-3","name":"Rev-A-Shelf utility tray, maple, 21\"+ cabinet (4WUT-3)","kind":"drawerins","folder":"Wood inserts","part":"4WUT-3","price":70.2,"minW":21,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"utility","note":"Your Wurth price 2026-12-14, item RV4WUT-3"},
  {"id":"ras-4wut-36-1","name":"Rev-A-Shelf utility tray, maple, 36\"+ cabinet (4WUT-36-1)","kind":"drawerins","folder":"Wood inserts","part":"4WUT-36-1","price":130.91,"minW":36,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"utility","note":"Your Wurth price 2026-12-14, item RV4WUT-36-1"},
  {"id":"ras-4wkb-1","name":"Rev-A-Shelf knife block insert, maple (4WKB-1)","kind":"drawerins","folder":"Wood inserts","part":"4WKB-1","price":89.2,"minW":21,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"knife","note":"Your Wurth price 2026-12-14, item RV4WKB-1"},
  {"id":"ras-4wdkb-1","name":"Rev-A-Shelf double knife block insert, maple (4WDKB-1)","kind":"drawerins","folder":"Wood inserts","part":"4WDKB-1","price":100.76,"minW":21,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"knife","note":"Your Wurth price 2026-12-14, item RV4WDKB-1"},
  {"id":"ras-4dps-2421","name":"Rev-A-Shelf peg system, maple, 27\"+ cabinet (4DPS-2421)","kind":"drawerins","folder":"Wood inserts","part":"4DPS-2421","price":86.72,"minW":27,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"peg","note":"Your Wurth price 2026-12-14, item RV4DPS-2421"},
  {"id":"ras-4dps-3021","name":"Rev-A-Shelf peg system, maple, 33\"+ cabinet (4DPS-3021)","kind":"drawerins","folder":"Wood inserts","part":"4DPS-3021","price":103.24,"minW":33,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"peg","note":"Your Wurth price 2026-12-14, item RV4DPS-3021"},
  {"id":"ras-4wtcd-15hsc-1","name":"Rev-A-Shelf two-tier cutlery drawer, 15\" cabinet (4WTCD-15HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4WTCD-15HSC-1","price":161.05,"minW":15,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"tier","note":"Your Wurth price 2026-12-14, item RV4WTCD-15HSC-1"},
  {"id":"ras-4wtcd-18hsc-1","name":"Rev-A-Shelf two-tier cutlery drawer, 18\" cabinet (4WTCD-18HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4WTCD-18HSC-1","price":184.1,"minW":18,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"tier","note":"Your Wurth price 2026-12-14, item RV4WTCD-18HSC-1"},
  {"id":"ras-4wtcd-30hsc-1","name":"Rev-A-Shelf two-tier cutlery drawer, 30\" cabinet (4WTCD-30HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4WTCD-30HSC-1","price":325.9,"minW":30,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"tier","note":"Your Wurth price 2026-12-14, item RV4WTCD-30HSC-1"},
  {"id":"ras-4wtcd-36hsc-1","name":"Rev-A-Shelf two-tier cutlery drawer, 36\" cabinet (4WTCD-36HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4WTCD-36HSC-1","price":355.97,"minW":36,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"tier","note":"Your Wurth price 2026-12-14, item RV4WTCD-36HSC-1"},
  {"id":"ras-4kcb-18hsc-1","name":"Rev-A-Shelf knife + cutting board drawer, 18\" cabinet (4KCB-18HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4KCB-18HSC-1","price":218.87,"minW":18,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"kcb","note":"Your Wurth price 2026-12-14, item RV4KCB-18HSC-1"},
  {"id":"ras-4kcb-21hsc-1","name":"Rev-A-Shelf knife + cutting board drawer, 21\" cabinet (4KCB-21HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4KCB-21HSC-1","price":241.99,"minW":21,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"kcb","note":"Your Wurth price 2026-12-14, item RV4KCB-21HSC-1"},
  {"id":"ras-4kcb-24hsc-1","name":"Rev-A-Shelf knife + cutting board drawer, 24\" cabinet (4KCB-24HSC-1)","kind":"drawerins","folder":"Wood inserts","part":"4KCB-24HSC-1","price":260.16,"minW":24,"minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"kcb","note":"Your Wurth price 2026-12-14, item RV4KCB-24HSC-1"},
  {"id":"ras-4wctm-12bbscdm1","name":"Rev-A-Shelf wood top-mount trash pull-out, single, soft-close (4WCTM-12BBSCDM1)","kind":"trash","folder":"Wood inserts","part":"4WCTM-12BBSCDM1","price":111.49,"minW":11.5,"minH":18.875,"minD":21.25,"src":"Wurth Louis (Rev-A-Shelf)","model":"woodtrash","note":"Your Wurth price 2026-12-14, item RV4WCTM-12BBSCDM1"},
  {"id":"ras-4wctm-15bbscdm2","name":"Rev-A-Shelf wood top-mount trash pull-out, double, soft-close (4WCTM-15BBSCDM2)","kind":"trash","folder":"Wood inserts","part":"4WCTM-15BBSCDM2","price":124.93,"minW":11.5,"minH":18.875,"minD":21.25,"src":"Wurth Louis (Rev-A-Shelf)","model":"woodtrash","note":"Your Wurth price 2026-12-14, item RV4WCTM-15BBSCDM2"},
  {"id":"ras-4wctm-18bbscdm2","name":"Rev-A-Shelf wood top-mount trash pull-out, double, soft-close (4WCTM-18BBSCDM2)","kind":"trash","folder":"Wood inserts","part":"4WCTM-18BBSCDM2","price":144.93,"minW":14.5,"minH":18.875,"minD":21.25,"src":"Wurth Louis (Rev-A-Shelf)","model":"woodtrash","note":"Your Wurth price 2026-12-14, item RV4WCTM-18BBSCDM2"},
  {"id":"ras-4wctm-2150bbscdm-2","name":"Rev-A-Shelf wood top-mount trash pull-out, double, soft-close (4WCTM-2150BBSCDM-2)","kind":"trash","folder":"Wood inserts","part":"4WCTM-2150BBSCDM-2","price":127.23,"minW":17.5,"minH":18.875,"minD":21.25,"src":"Wurth Louis (Rev-A-Shelf)","model":"woodtrash","note":"Your Wurth price 2026-12-14, item RV4WCTM-2150BBSCDM-2"},
  {"id":"ras-4wctm-2450bbscdm-2","name":"Rev-A-Shelf wood top-mount trash pull-out, double, soft-close (4WCTM-2450BBSCDM-2)","kind":"trash","folder":"Wood inserts","part":"4WCTM-2450BBSCDM-2","price":204,"minW":20.5,"minH":18.875,"minD":21.25,"src":"Wurth Louis (Rev-A-Shelf)","model":"woodtrash","note":"Your Wurth price 2026-12-14, item RV4WCTM-2450BBSCDM-2"},
  {"id":"ras-448-bcsc-5c","name":"Rev-A-Shelf wood base pull-out organizer, soft-close (448-BCSC-5C)","kind":"pullout","folder":"Wood inserts","part":"448-BCSC-5C","price":225.78,"minW":6,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodpo","note":"Your Wurth price 2026-12-14, item RV448-BCSC-5C"},
  {"id":"ras-448-bcsc-8c","name":"Rev-A-Shelf wood base pull-out organizer, soft-close (448-BCSC-8C)","kind":"pullout","folder":"Wood inserts","part":"448-BCSC-8C","price":246.41,"minW":8.75,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodpo","note":"Your Wurth price 2026-12-14, item RV448-BCSC-8C"},
  {"id":"ras-448-bcsc-11c","name":"Rev-A-Shelf wood base pull-out organizer, soft-close (448-BCSC-11C)","kind":"pullout","folder":"Wood inserts","part":"448-BCSC-11C","price":317.08,"minW":11.75,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodpo","note":"Your Wurth price 2026-12-14, item RV448-BCSC-11C"},
  {"id":"ras-448-bcsc-14c","name":"Rev-A-Shelf wood base pull-out organizer, soft-close (448-BCSC-14C)","kind":"pullout","folder":"Wood inserts","part":"448-BCSC-14C","price":366.09,"minW":14.75,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodpo","note":"Your Wurth price 2026-12-14, item RV448-BCSC-14C"},
  {"id":"ras-448ut-bcsc-5c","name":"Rev-A-Shelf utensil bin pull-out, soft-close (448UT-BCSC-5C)","kind":"pullout","folder":"Wood inserts","part":"448UT-BCSC-5C","price":262.07,"minW":6,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodut","note":"Your Wurth price 2026-12-14, item RV448UT-BCSC-5C"},
  {"id":"ras-448ut-bcsc-8c","name":"Rev-A-Shelf utensil bin pull-out, soft-close (448UT-BCSC-8C)","kind":"pullout","folder":"Wood inserts","part":"448UT-BCSC-8C","price":313.65,"minW":8.75,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodut","note":"Your Wurth price 2026-12-14, item RV448UT-BCSC-8C"},
  {"id":"ras-448ut-bcsc-11c","name":"Rev-A-Shelf utensil bin pull-out, soft-close (448UT-BCSC-11C)","kind":"pullout","folder":"Wood inserts","part":"448UT-BCSC-11C","price":386.61,"minW":11.75,"minH":22,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodut","note":"Your Wurth price 2026-12-14, item RV448UT-BCSC-11C"},
  {"id":"ras-5343-08-mp","name":"Rev-A-Shelf maple pantry pull-out, 43-3/8\" tall (5343-08-MP)","kind":"pullout","folder":"Wood inserts","part":"5343-08-MP","price":791.22,"minW":8.25,"minH":44,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"pantry","note":"Your Wurth price 2026-12-14, item RV5343-08-MP"},
  {"id":"ras-5343-10-mp","name":"Rev-A-Shelf maple pantry pull-out, 43-3/8\" tall (5343-10-MP)","kind":"pullout","folder":"Wood inserts","part":"5343-10-MP","price":833.41,"minW":10.25,"minH":44,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"pantry","note":"Your Wurth price 2026-12-14, item RV5343-10-MP"},
  {"id":"ras-5343-13-mp","name":"Rev-A-Shelf maple pantry pull-out, 43-3/8\" tall (5343-13-MP)","kind":"pullout","folder":"Wood inserts","part":"5343-13-MP","price":838.39,"minW":13.25,"minH":44,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"pantry","note":"Your Wurth price 2026-12-14, item RV5343-13-MP"},
  {"id":"ras-5343-16-mp","name":"Rev-A-Shelf maple pantry pull-out, 43-3/8\" tall (5343-16-MP)","kind":"pullout","folder":"Wood inserts","part":"5343-16-MP","price":893.01,"minW":16.25,"minH":44,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"pantry","note":"Your Wurth price 2026-12-14, item RV5343-16-MP"},
  {"id":"ras-5343-19-mp","name":"Rev-A-Shelf maple pantry pull-out, 43-3/8\" tall (5343-19-MP)","kind":"pullout","folder":"Wood inserts","part":"5343-19-MP","price":922.62,"minW":19.25,"minH":44,"minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"pantry","note":"Your Wurth price 2026-12-14, item RV5343-19-MP"},
  {"id":"ras-ld-4bw-472-28-1","name":"Rev-A-Shelf wood lazy susan, kidney 2-shelf (LD-4BW-472-28-1)","kind":"lazy","folder":"Wood inserts","part":"LD-4BW-472-28-1","price":168.17,"minW":"","minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodlazy","note":"Your Wurth price 2026-12-14, item RVLD-4BW-472-28-1"},
  {"id":"ras-ld-4bw-472-32-1","name":"Rev-A-Shelf wood lazy susan, kidney 2-shelf (LD-4BW-472-32-1)","kind":"lazy","folder":"Wood inserts","part":"LD-4BW-472-32-1","price":190.61,"minW":"","minH":"","minD":"","src":"Wurth Louis (Rev-A-Shelf)","model":"woodlazy","note":"Your Wurth price 2026-12-14, item RVLD-4BW-472-32-1"}
];
// 0.64.670: a drawer insert's model (its library item's, else its own), and how many spaces tray dividers in a drawer make
// across W inches (about one every 5", at least 3): one rule for the 3D and the cut parts (buildParts).
const drawerInsModel = it => ((typeof intItemOf === 'function' && intItemOf(it)) || {}).model || it.model || '';
const drawerTrayN = W => Math.max(3, Math.round(W / 5));
const WOOD_MAPLE = '#d8b98a', WOOD_DARK = '#b38a58';

// Drawer inserts on drawer f of cabinet c, drawn into the drawer's group (they open with it). bx = the drawer box as cut
// (drawerBoxAt): sides x0..x1, bottom at z (+ recess + bottom), box front at front, depth d.
// look(m) = the 3D material for sheet m as the drawer box draws it (view3d): shop-made tray dividers are cut from the box's
// own material (drawerTrayMat, build.js), so they are drawn in it, as thick as that sheet.
function woodIns3d(c, f, bx, into, look) {
  const list = (c.inserts || []).filter(it => it.type === 'drawerins' && it.row !== undefined && it.row !== '' && +it.row === f.row);
  if (!list.length || typeof THREE === 'undefined') return;
  const X0 = bx.x0 + bx.st + 0.125, X1 = bx.x1 - bx.st - 0.125, Y0 = bx.z + (bx.rec || 0) + (bx.bt || 0.5), Hh = Math.max(1.2, bx.h - (bx.rec || 0) - (bx.bt || 0.5) - 0.4);
  const Zb = bx.front - bx.d + bx.st + 0.125, Zf = bx.front - bx.st - 0.125;
  const add = o => { o.userData.layer = 'drawerBox'; into.add(o); };
  // Two or more inserts in one drawer share it side by side.
  list.forEach((it, i) => { const w = (X1 - X0) / list.length, x = (typeof intItemOf === 'function' && intItemOf(it)) || {}, md = x.model || it.model || 'cutlery';
    const tm = md === 'traydiv' && look && bx.side && typeof drawerTrayMat === 'function' ? drawerTrayMat(it, bx.side, bx.bottom || bx.side) : null;
    woodModel(md, X0 + i * w, X0 + (i + 1) * w, Y0, Math.min(Hh, md === 'traydiv' ? Hh - 0.5 : x.model === 'peg' ? 6 : x.model === 'tier' ? 4.5 : 2.5), Zb, Zf, add, tm && { M: look(tm), t: +tm.thick || 0.25 }); });
}
function woodModel(m, x0, x1, y0, h, zb, zf, add, own) {
  const M = own ? own.M : flat3(WOOD_MAPLE), Dk = flat3(WOOD_DARK), W = x1 - x0, D = zf - zb, cx = (x0 + x1) / 2, cz = (zb + zf) / 2, wt = 0.375;
  const tray = (ax0, ax1, ay, ah, azb, azf) => { const w = ax1 - ax0, d = azf - azb, mx = (ax0 + ax1) / 2, mz = (azb + azf) / 2;
    add(box3(w, 0.25, d, M, mx, ay + 0.125, mz, false));
    [ax0 + wt / 2, ax1 - wt / 2].forEach(x => add(box3(wt, ah, d, M, x, ay + ah / 2, mz, false)));
    [azb + wt / 2, azf - wt / 2].forEach(z => add(box3(w - 2 * wt, ah, wt, M, mx, ay + ah / 2, z, false))); };
  const runsX = (n, ay, ah, azb, azf, ax0 = x0, ax1 = x1) => { for (let i = 1; i < n; i++) add(box3(0.25, ah, azf - azb, M, ax0 + (ax1 - ax0) * i / n, ay + ah / 2, (azb + azf) / 2, false)); };
  const cyl = (r, hh, mat, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, hh, 14), mat); o.position.set(x, y, z); add(o); };
  if (m === 'cutlery') { tray(x0, x1, y0, h, zb, zf); runsX(Math.max(3, Math.round(W / 3.2)), y0, h * 0.9, zb + D * 0.3, zf); add(box3(W - 0.75, h * 0.9, 0.25, M, cx, y0 + h * 0.45, zb + D * 0.3, false)); return; }
  // 0.64.655 (Ayden 2026-12-22, Argyle double oven tower: "The drawer on the bottom has tray dividers inside as well"):
  // upright slats front to back across the drawer, standing almost as tall as the box, for trays and baking sheets.
  if (m === 'traydiv') { const n = drawerTrayN(W), tk = own ? own.t : 0.25; for (let i = 1; i < n; i++) add(box3(tk, h, D, M, x0 + W * i / n, y0 + h / 2, cz, false)); return; }
  if (m === 'utility') { tray(x0, x1, y0, h, zb, zf); runsX(Math.max(2, Math.round(W / 6)), y0, h * 0.9, zb, zf); return; }
  if (m === 'spice') { // three tiers stepping up toward the back, jars lying on them
    for (let k = 0; k < 3; k++) { const za = zb + D * (2 - k) / 3, zc = za + D / 3, hy = 0.6 + k * 0.55;
      add(box3(W, hy, zc - za, M, cx, y0 + hy / 2, (za + zc) / 2, false));
      const n = Math.max(2, Math.floor(W / 2.1)); for (let j = 0; j < n; j++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, Math.min(4, D / 3 - 0.8), 12), flat3(j % 2 ? '#e9e4da' : '#c9b49a')); o.rotation.x = Math.PI / 2; o.position.set(x0 + W * (j + 0.5) / n, y0 + hy + 0.8, zc - Math.min(4, D / 3 - 0.8) / 2 - 0.3); add(o); } }
    return; }
  if (m === 'knife') { const bw = Math.min(W, 7); add(box3(bw, Math.min(h, 2.2), D, M, x0 + bw / 2, y0 + Math.min(h, 2.2) / 2, cz, false));
    for (let i = 0; i < 6; i++) add(box3(0.12, 0.05, D * 0.75, flat3('#2b2622'), x0 + 0.8 + i * (bw - 1.6) / 5, y0 + Math.min(h, 2.2) + 0.03, cz, false)); return; }
  if (m === 'peg') { add(box3(W, 0.6, D, M, cx, y0 + 0.3, cz, false)); const nx = Math.max(2, Math.floor(W / 4)), nz = Math.max(2, Math.floor(D / 4));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if ((i + j) % 2 === 0) cyl(0.6, Math.min(h, 5) - 0.6, flat3(WOOD_DARK), x0 + W * (i + 0.5) / nx, y0 + 0.6 + (Math.min(h, 5) - 0.6) / 2, zb + D * (j + 0.5) / nz);
    return; }
  if (m === 'tier') { tray(x0, x1, y0, h * 0.45, zb, zf); runsX(Math.max(3, Math.round(W / 3.2)), y0, h * 0.4, zb, zf); tray(x0 + 0.4, x1 - 0.4, y0 + h * 0.55, h * 0.4, zb + D * 0.45, zf - 0.4); runsX(Math.max(2, Math.round(W / 4)), y0 + h * 0.55, h * 0.36, zb + D * 0.45, zf - 0.4, x0 + 0.4, x1 - 0.4); return; }
  if (m === 'kcb') { const bw = Math.min(W * 0.35, 6); woodModel('knife', x1 - bw, x1, y0, h, zb, zf, add); add(box3(W - bw - 0.25, 0.75, D, Dk, x0 + (W - bw - 0.25) / 2, y0 + 0.375, cz, false)); return; }
}
// Bins, pull-outs and pantries with a wood model (view3d.js draws the cans/frames; this adds the maple parts).
function woodBinFrame3d(x0, x1, z0, zb, zf, add) { const M = flat3(WOOD_MAPLE), W = x1 - x0, cx = (x0 + x1) / 2;
  add(box3(W, 0.6, zf - zb, M, cx, z0 + 0.3, (zb + zf) / 2, false)); add(box3(W, 2, 0.6, M, cx, z0 + 1.6, zf - 0.3, false)); }
// 0.64.503: a waste bin built from Mozaik's parts (Trash Blum 563 (Double)563, Mozaik's CNC Trash Pullout) drawn as that
// model, sized by its own parameters like its parts: a wood box GuideW in from each side of the opening (where the guides
// go), THeight1 tall at the front, TDepth deep, GuideBR up off the cabinet bottom; its back is the low one (9"); the top
// deck has a cut-out for each can and the cans hang in them, rims just over the deck. bi = the library product, one = a
// single can, o = the opening { x0, x1, z0, z1, back, d } (inches), wm = the box's wood (the drawer box material).
function mozBin3d(bi, one, o, wm, add) {
  const pv = n => { const q = (bi.params || []).find(x => String(x.n).toLowerCase() === n); return q && +q.v > 0 ? +q.v / 25.4 : 0; };
  const gw = pv('guidew') || pv('tpodguidew') || 21 / 25.4, st = 0.5;
  const x0 = o.x0 + gw - st, x1 = o.x1 - gw + st, W = x1 - x0, cx = (x0 + x1) / 2;
  const zb = o.z0 + (pv('guidebr') || pv('tpodguidebr') || 0.5), H = Math.max(6, Math.min(o.canH > 0 ? o.canH : pv('theight1') || pv('tpodheight') || 15, o.z1 - zb - 0.5));
  const D = Math.max(10, Math.min(pv('tdepth') || pv('tpoddepth') || 21, o.d - 1)), zf = o.back + o.d - 0.25, zr = zf - D, cz = zf - D / 2;
  const hb = Math.min(H, 9), can = flat3('#e9e7e1');
  // 0.64.599: an open frame like a bought pull-out, so the cans show: sides low like the back, corner posts up to the deck,
  // and the front full height only as a narrow frame (stiles + top rail) for the false front to fasten to.
  [x0 + st / 2, x1 - st / 2].forEach(x => { add(box3(st, hb, D, wm, x, zb + hb / 2, cz, false));                       // sides, low
    [zf - 0.75, zr + 0.75].forEach(z => add(box3(st, H - hb, 1.5, wm, x, zb + hb + (H - hb) / 2, z, false))); });       // corner posts
  add(box3(W - 2 * st, st, D, wm, cx, zb + st / 2, cz, false));                                                          // bottom
  add(box3(W - 2 * st, hb, st, wm, cx, zb + hb / 2, zf - st / 2, false));                                                // front, low (the false front is fastened to it and the posts)
  add(box3(W - 2 * st, hb, st, wm, cx, zb + hb / 2, zr + st / 2, false));                                                // back, low
  // The top deck with a hole for each can: a frame of strips (front, back, ends, and between the cans on a double).
  const n = one ? 1 : 2, rim = 1, mid = 1, yT = zb + H - st / 2, iw = W - 2 * st, hw = (iw - 2 * rim - (n - 1) * mid) / n, hd = D - 2 * st - 2 * 1.5;
  add(box3(iw, st, 1.5, wm, cx, yT, zf - st - 0.75, false)); add(box3(iw, st, 1.5, wm, cx, yT, zr + st + 0.75, false));
  for (let i = 0; i <= n; i++) add(box3(i === 0 || i === n ? rim : mid, st, hd, wm, x0 + st + (i === 0 ? rim / 2 : i === n ? iw - rim / 2 : rim + i * hw + (i - 0.5) * mid), yT, cz, false));
  // The cans: tapered a little toward the bottom (two boxes), hanging from a rim just over the deck.
  // 0.64.599 (Ayden 2026-12-19, Covered Bridge #115: "the actual trash can needs to look smaller and more like a trash
  // drawer pullout you might find online"): each can stands clear of the frame and of the other (3/4" round it), tapers
  // to the bottom in three steps, has a rolled rim and a hand slot front and back, in light grey plastic.
  const pl = flat3('#d8d6d0'), slot = flat3('#5b5e61');
  for (let i = 0; i < n; i++) {
    const ccx = x0 + st + rim + hw / 2 + i * (hw + mid), ch = H - st - 0.25 + 1.25, cy0 = zb + st + 0.25, cw = hw - 1.5, cd = hd - 1.5;
    [[0.84, 0, 0.34], [0.9, 0.34, 0.33], [0.96, 0.67, 0.33]].forEach(([k, a, f]) => add(box3(cw * k, ch * f, cd * k, pl, ccx, cy0 + ch * (a + f / 2), cz, false)));
    add(box3(cw + 0.5, 0.4, cd + 0.5, pl, ccx, cy0 + ch + 0.2, cz, false));                                        // rim
    [-1, 1].forEach(sd => add(box3(Math.min(4, cw * 0.45), 0.9, 0.06, slot, ccx, cy0 + ch - 1.3, cz + sd * (cd * 0.96 / 2 + 0.02), false)));   // hand slots
  }
}
// 0.64.503 (Covered Bridge #103): a pull-out built from Mozaik's parts (the _PAC Spice 563H pull-outs) drawn as what its
// parts make: a front and back panel the full height of the opening, a bottom and top, shelves spaced evenly between
// (as many as its shelf part's quantity), each shelf and the bottom with a 4" rail down each side to hold the bottles.
// Its box sits GuideW in from each side of the opening, on the guides. o = { x0, x1, z0, z1, back, d } (inches).
function mozPullOut3d(bi, o, wm, add) {
  const pv = n => { const q = (bi.params || []).find(x => String(x.n).toLowerCase() === n); return q && +q.v > 0 ? +q.v / 25.4 : 0; };
  const gw = pv('guidew') || 21 / 25.4, st = 0.625, bt = 0.25;
  const x0 = o.x0 + gw - 0.5, x1 = o.x1 - gw + 0.5, W = Math.max(2, x1 - x0), cx = (x0 + x1) / 2;
  const y0 = o.z0 + 0.5, H = Math.max(6, o.z1 - o.z0 - 1.5), D = Math.max(10, o.d - 1.75), zf = o.back + o.d - 0.25, zr = zf - D, cz = zf - D / 2;
  const sp = (bi.parts || []).find(q => /shel/i.test(q.n || '')), n = Math.max(0, Math.min(6, sp ? +sp.q || 1 : 2));
  add(box3(W, H, st, wm, cx, y0 + H / 2, zf - st / 2, false)); add(box3(W, H, st, wm, cx, y0 + H / 2, zr + st / 2, false));   // front, back
  const inD = D - 2 * st, zs = [y0 + bt / 2, ...Array.from({ length: n }, (_, i) => y0 + (H * (i + 1)) / (n + 1)), y0 + H - bt / 2];
  zs.forEach((z, i) => {
    add(box3(W, i === 0 || i === zs.length - 1 ? bt : st, inD, wm, cx, z, cz, false));
    if (i < zs.length - 1) [x0 + 0.3, x1 - 0.3].forEach(x => add(box3(0.6, 4, inD, wm, x, z + 2, cz, false)));   // the side rails
  });
}
// 0.64.593: the peg board's face: brushed stainless with a 1" grid of round holes, one inch of picture per inch of board.
function pegBoardMat3(d, h) {
  const k = 'peg', R = typeof R3 !== 'undefined' && R3, c = pegBoardMat3.c || (pegBoardMat3.c = {});
  if (!c.tex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    g.fillStyle = '#c7cbce'; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(255,255,255,0.18)'; for (let y = 0; y < 64; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
    g.fillStyle = '#2f3234'; g.beginPath(); g.arc(32, 32, 9, 0, Math.PI * 2); g.fill();
    c.tex = new THREE.CanvasTexture(cv); c.tex.wrapS = c.tex.wrapT = THREE.RepeatWrapping; if (THREE.SRGBColorSpace) c.tex.colorSpace = THREE.SRGBColorSpace; }
  const key = k + '|' + Math.round(d) + 'x' + Math.round(h) + (R ? 'r' : '');
  if (!c[key]) { const t = c.tex.clone(); t.needsUpdate = true; t.repeat.set(Math.round(d), Math.round(h));
    c[key] = new THREE.MeshStandardMaterial({ map: t, metalness: R ? 0.55 : 0.1, roughness: 0.45 }); }
  return c[key];
}
function woodPull3d(model, x0, x1, z0, z1, zb, zf, add) {
  const M = flat3(WOOD_MAPLE), W = x1 - x0, H = z1 - z0, D = zf - zb, cx = (x0 + x1) / 2, cz = (zb + zf) / 2;
  // 0.64.590: the peg board filler pull-out (BFPOSS). 0.64.593 (Ayden 2026-12-19: "pot holder looks bad", "try to find
  // models or try again", "make the corkboard have color"; no maker model to be had): drawn like the real one: a
  // perforated stainless peg board (1" holes grid, both faces) in a chrome frame (posts front and back, rails top and
  // bottom), black hooks out both faces (12 pegs, 6 doubles), and what hangs on them: copper pots and pans, wood
  // handled utensils, a cutting board, so it reads as a pot and utensil holder.
  if (model === 'pegfill') {
    const R = typeof R3 !== 'undefined' && R3, met = c => (R && typeof metal3 === 'function' ? metal3(c) : flat3(c));
    const chrome = met('#d4d8dc'), hk = flat3('#26282a'), cu = met('#b8733f'), wd = flat3('#9a6a3e'), cb = flat3('#c89a64');
    const bd = Math.min(D, 23) - 0.5, bz = zf - bd / 2, bh = H - 2.5, by = z0 + 1.25 + bh / 2, zb0 = bz - bd / 2;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, bh, bd), pegBoardMat3(bd, bh)); board.position.set(cx, by, bz); add(board);
    [zb0 + 0.4, zb0 + bd - 0.4].forEach(z => add(box3(0.75, H - 0.5, 0.75, chrome, cx, z0 + H / 2, z, false)));      // posts
    [z0 + 0.75, z1 - 0.6].forEach(y => add(box3(0.75, 0.75, bd, chrome, cx, y, bz, false)));                         // rails
    const hook = (sd, y, z, two) => {                                                                                 // J hooks
      (two ? [-0.6, 0.6] : [0]).forEach(dz => { add(box3(2.2, 0.16, 0.16, hk, cx + sd * 1.13, y, z + dz, false)); add(box3(0.16, 0.7, 0.16, hk, cx + sd * 2.15, y + 0.33, z + dz, false)); });
    };
    const rows = [0.2, 0.45, 0.72].map(k => z0 + 2 + k * (H - 4));
    const cyl = (r, h, m, x, y, z, rx) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, h, 20), m); o.position.set(x, y, z); if (rx) o.rotation.z = rx; add(o); };
    [-1, 1].forEach(sd => {
      rows.forEach((y, ri) => [0.22, 0.5, 0.78].forEach((k, ki) => { if ((ri + ki) % 3 === 2) return; hook(sd, y, zb0 + bd * k, ri === 0); }));
      // 0.64.599 (Ayden 2026-12-19: "add some pots on their or pans"): each face hangs a skillet and a saucepan by their
      // handles off the top row, bottoms to the board, and a lid off the low row; all kept inside the pull-out's width.
      const hw = Math.max(1.2, W / 2 - 0.4), y2 = rows[2], sk = Math.min(4.6, (H - 4) * 0.16), sp = Math.min(3.1, sk * 0.72);
      const pan = (r, deep, z, yt) => { const dx = Math.min(deep, hw - 0.25), x = cx + sd * (0.2 + dx / 2), yc = yt - 1.1 - r;
        cyl(r, dx, cu, x, yc, z, Math.PI / 2);                                                                      // body, bottom to the board
        add(box3(0.3, 1.2 + r * 0.9, 0.85, cu, cx + sd * (0.2 + dx * 0.85), yt - 0.5 - r * 0.45, z, false)); };      // handle up to its hook
      pan(sk, 0.9, zb0 + bd * 0.32, y2);                                                                            // skillet
      pan(sp, sp * 1.05, zb0 + bd * 0.74, y2);                                                                      // saucepan
      { const r = sp * 1.02, z = zb0 + bd * 0.5, yt = rows[0] + (rows[1] - rows[0]) * 0.55;                         // lid + knob
        cyl(r, 0.3, met('#c9cdd1'), cx + sd * 0.45, yt - r, z, Math.PI / 2); add(box3(0.5, 0.6, 0.9, hk, cx + sd * 0.8, yt - r, z, false)); }
      [0.22, 0.78].forEach((k, i) => { const z = zb0 + bd * k, y = rows[1];
        add(box3(0.3, 5, 0.7, wd, cx + sd * 1.9, y - 2.8, z, false)); add(box3(0.25, 4, i ? 2.2 : 1.2, met('#c9cdd1'), cx + sd * 1.9, y - 7.3, z, false)); });
    });
    return;
  }
  add(box3(0.6, H, D * 0.9, M, cx, z0 + H / 2, cz, false));                                   // the center back/side panel
  const n = model === 'pantry' ? Math.max(4, Math.min(7, Math.floor(H / 8))) : 3;
  for (let i = 0; i < n; i++) { const y = z0 + 1 + i * (H - 3) / Math.max(1, n - 1);
    add(box3(W, 0.5, D * 0.9, M, cx, y, cz, false));
    [zb + D * 0.05 + 0.2, zf - D * 0.05 - 0.2].forEach(z => add(box3(W, 2, 0.4, M, cx, y + 1.25, z, false))); }
  if (model === 'woodut') [0.3, 0.7].forEach(k => add(box3(W * 0.8, 6, 3.5, flat3('#9aa1a7'), cx, z1 - 5, zb + D * k, false)));
}
