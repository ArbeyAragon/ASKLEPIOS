"""Generates docs/BOM.md and docs/bom.csv for the CET-QUIR robot + ASKLEPIOS controller.
Source: original/docs/LISTA_DE_MATERIALES.md (prices checked 2026-10-19, unverified, US$,
without shipping/taxes) translated and extended with sourcing and manufacturing per part.
usage: python3 tools/gen-bom.py"""
import csv, os, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ali = lambda q: f"https://www.aliexpress.com/w/wholesale-{q}.html"
amz = lambda q: "https://www.amazon.com/s?k=" + urllib.parse.quote_plus(q)
lcsc = lambda q: "https://www.lcsc.com/search?q=" + urllib.parse.quote_plus(q)
dk = lambda q: "https://www.digikey.com/en/products/result?keywords=" + urllib.parse.quote_plus(q)

# (qty, part, unit US$, aliexpress search slug, (alt name, alt url), manufacturing / preparation, notes)
SECTIONS = [
 ("Arms with mechanical RCM (×3: two instrument arms, one camera arm)", [
  (9, "Gimbal BLDC motor GM5208-24 (24N22P, hollow shaft)", 32.00, "GM5208-gimbal-motor", ("Amazon", amz("GM5208 gimbal motor")), "Buy as-is; press-fit AS5048A magnet on the shaft", "3 per arm: shoulder, pitch, yaw. Ask for Kv and phase R"),
  (2, "Gimbal motor GM4108H-120T", 28.00, "GM4108-gimbal-motor", ("Amazon", amz("GM4108 gimbal motor")), "Buy as-is", "Instrument roll (instrument arms only)"),
  (3, "Stepper NEMA17 1.7 A 0.4 N·m (17HS4401)", 9.00, "NEMA17-17HS4401", ("Amazon", amz("17HS4401 nema 17")), "Buy as-is", "Insertion axis"),
  (3, "Linear rail MGN12H 300 mm with carriage", 12.00, "MGN12H-300mm-linear-rail", ("Amazon", amz("MGN12H 300mm linear rail")), "Clean and re-grease; drill M3 holes in the printed carriage", "Insertion axis"),
  (3, "GT2 6 mm belt 2 m + 2 × 20T Ø5 pulleys + idler", 6.00, "GT2-belt-20T-pulley-kit", ("Amazon", amz("GT2 belt 20T pulley kit")), "Cut belt to length, clamp in printed tensioner", "Insertion axis"),
  (18, "Magnetic encoder AS5048A module + diametral magnet", 4.50, "AS5048A-encoder-module", ("Digi-Key", dk("AS5048A")), "Solder header; mount in printed bracket at 1 mm air gap", "2 per gimbal axis (motor + output)"),
  (18, "Bearing 686ZZ (6×13×5)", 0.60, "686ZZ-bearing", ("Amazon", amz("686ZZ bearing")), "Press into reamed H7 bores of the aluminium bars", "Parallelogram pivots (8 per arm) + spares"),
  (6, "Bearing 6806ZZ (30×42×7)", 3.50, "6806ZZ-bearing", ("Amazon", amz("6806ZZ bearing")), "Press into printed/turned housing", "Shoulder and pitch"),
  (9, "Bearing 6701ZZ (12×18×4)", 1.20, "6701ZZ-bearing", ("Amazon", amz("6701ZZ bearing")), "Fit on the turned eccentric", "Cycloidal eccentric"),
  (200, "Steel dowel pin Ø4 × 20 mm", 0.12, "dowel-pin-4mm-20mm-steel", ("Amazon", amz("dowel pin 4mm x 20mm")), "Press into printed ring (ream Ø4 H7)", "20 per reducer + output pins"),
  (9, "Spring-applied electromagnetic brake 24 V 1 N·m, normally closed", 22.00, "electromagnetic-brake-24V-normally-closed-1Nm", ("Amazon", amz("24V electromagnetic brake normally closed")), "Buy as-is; printed adapter flange", "Shoulder, pitch, yaw: arm holds when unpowered"),
  (3, "Extension spring 60 N, 80 mm (assortment)", 6.00, "extension-spring-assortment-kit", ("Amazon", amz("extension spring assortment")), "Select by measured rate", "Gravity compensation"),
  (6, "Aluminium 5083 sheet 5 mm, 500 × 500 mm", 28.00, "aluminum-sheet-5mm-500x500", ("SendCutSend (cut to file)", "https://sendcutsend.com/"), "Laser/waterjet/CNC cut from DXF; ream pivot holes H7 in a common jig", "Parallelogram bars and plates"),
  (3, "Aluminium 4040 extrusion slot 8, 1200 mm", 24.00, "4040-aluminum-extrusion-1200mm", ("Amazon", amz("4040 aluminum extrusion 1200mm")), "Saw to 1100 mm, square the ends, tap M8", "Arm column"),
  (5, "PA-CF filament 1.75 mm, 1 kg", 38.00, "PA-CF-filament-1.75mm", ("Amazon", amz("PA-CF filament 1.75mm")), "Dry 80 °C 6 h; FDM with hardened nozzle, enclosed printer", "Cycloidal discs, carriages, instrument frames"),
  (6, "PETG filament 1.75 mm, 1 kg", 16.00, "PETG-filament-1.75mm-1kg", ("Amazon", amz("PETG filament 1.75mm 1kg")), "FDM 0.2 mm layers, 4 perimeters", "Housings and covers"),
  (3, "Optical end-stop sensor + magnets", 2.00, "optical-endstop-sensor", ("Amazon", amz("optical endstop sensor")), "Buy as-is", "Insertion home"),
  (3, "Stainless M3/M4/M5 screw kit + heat-set inserts", 14.00, "M3-M4-M5-stainless-screws-nuts-kit", ("Amazon", amz("M3 M4 M5 stainless screw kit heat set inserts")), "Install inserts with soldering iron", "Per arm"),
  (3, "Shielded cable 4×0.5 mm² 5 m + 8×0.22 mm² 5 m", 9.00, "shielded-cable-4-core-0.5mm", ("Amazon", amz("shielded cable 4 core 0.5mm2")), "Cut, crimp JST/Molex", "Power and signal"),
 ]),
 ("Instruments Ø8 × 350 mm (×4)", [
  (4, "Stainless 304 tube Ø8 × 0.5 × 500 mm", 4.00, "stainless-steel-tube-8mm-0.5mm", ("Amazon", amz("stainless tube 8mm OD 0.5mm wall")), "Cut to 350 mm with tube cutter, deburr inside", "Instrument shaft"),
  (2, "Superelastic nitinol wire Ø0.3 mm, 10 m", 12.00, "nitinol-wire-0.3mm-superelastic", ("Amazon", amz("nitinol wire 0.3mm superelastic")), "Cut 0.6 m, crimp Ø1 ferrules; run-in 200 cycles at 10 N. Never solder", "4 tendons × 4 instruments + fatigue tests. Buy one batch"),
  (2, "PTFE tube Ø0.5/Ø0.9 mm, 10 m", 6.00, "PTFE-tube-0.5mm-0.9mm", ("Amazon", amz("PTFE tubing 0.5mm ID")), "Cut, glue into printed spacers every 50 mm", "Tendon sheaths"),
  (16, "Bearing 684ZZ (4×9×4)", 0.50, "684ZZ-bearing", ("Amazon", amz("684ZZ bearing")), "Press into instrument housing", "Tendon drums"),
  (16, "Stainless shaft Ø4 × 30 mm (+ Ø10 drum turned locally)", 6.00, "stainless-shaft-4mm-30mm", ("Xometry (turning)", "https://www.xometry.com/"), "Lathe: drum Ø10 h7 in 303 stainless, set-screw hole M3", "Price of the shaft; turning in services"),
  (4, "Stainless 316L sheet 1.5 mm, 100 × 100", 8.00, "316L-stainless-sheet-1.5mm", ("SendCutSend", "https://sendcutsend.com/"), "Wire EDM or fibre laser cut of jaws and wrist links (±0.05); alt. SLM print", "Labour in services"),
  (40, "Stainless pin Ø1 × 10 and Ø1.5 × 10 mm", 0.15, "stainless-pin-1mm-10mm", ("Amazon", amz("stainless dowel pin 1mm")), "Press-fit", "Wrist and gripper pivots"),
  (100, "Copper crimp ferrule Ø1.0", 0.05, "copper-crimp-ferrule-1mm", ("Amazon", amz("copper crimp sleeve 1mm")), "Crimp with swaging pliers", "Tendon terminations"),
  (4, "1-Wire EEPROM DS2431 + connector", 2.00, "DS2431-1-wire-eeprom", ("LCSC", lcsc("DS2431")), "Solder on small PCB in the housing", "Instrument ID and cycle counter"),
  (4, "Latch spring + magnet (bayonet)", 1.50, "small-compression-spring-kit", ("Amazon", amz("small compression spring kit")), "Buy as-is", "Quick-change interface"),
 ]),
 ("Stereo endoscope (×1, + spare sensors)", [
  (4, "OV9281 1 MP global-shutter camera module + M7 3.5 mm lens", 32.00, "OV9281-global-shutter-camera-module", ("Arducam", "https://www.arducam.com/"), "Expose FSIN pin for sync; mount in printed tip, 4.5 mm baseline", "2 in use + 2 spare"),
  (1, "Stainless 304 tube Ø10 × 0.5 × 500 mm", 5.00, "stainless-steel-tube-10mm-0.5mm", ("Amazon", amz("stainless tube 10mm OD 0.5mm wall")), "Cut to 350 mm", "Endoscope shaft"),
  (2, "1 W white LED 5700 K with lens + 350 mA driver", 2.00, "1W-white-LED-350mA-driver", ("LCSC", lcsc("1W white LED")), "Solder on aluminium star", "Illumination"),
  (1, "Plastic optical fibre Ø1 mm, 5 m", 4.00, "plastic-optical-fiber-1mm", ("Amazon", amz("plastic optical fiber 1mm")), "Cut and polish ends", "Light guide"),
  (2, "USB 3.0 micro-B cable 3 m", 5.00, "USB-3.0-micro-B-cable-3m", ("Amazon", amz("USB 3.0 micro B cable 3m")), "Buy as-is", ""),
 ]),
 ("Surgeon console", [
  (14, "Magnetic encoder AS5048A module", 4.50, "AS5048A-encoder-module", ("Digi-Key", dk("AS5048A")), "As above", "7 per master handle"),
  (2, "Bearing kit 625ZZ / 6800ZZ (10 pcs)", 6.00, "625ZZ-6800ZZ-bearing", ("Amazon", amz("625ZZ bearing")), "Press into printed joints", "Master joints"),
  (2, "Aluminium rod Ø8 1 m + tube Ø12 1 m", 8.00, "aluminum-rod-8mm-1m", ("Amazon", amz("aluminum rod 8mm 1m")), "Saw and drill", "Master parallelogram"),
  (2, "Counterweight 250 g", 4.00, "steel-counterweight-250g", ("Amazon", amz("steel counterweight 250g")), "Buy as-is", ""),
  (2, "5.5\" 1920×1080 IPS display + HDMI driver", 38.00, "5.5-inch-1920x1080-LCD-HDMI-driver-board", ("Amazon", amz("5.5 inch 1080p HDMI display")), "Mount in printed viewer", "Stereo viewer"),
  (2, "Aspheric lens Ø50 f = 50 mm (pair)", 6.00, "aspheric-lens-50mm-VR", ("Amazon", amz("50mm VR aspheric lens")), "Buy as-is", "Viewer optics"),
  (3, "Industrial momentary foot pedal", 7.00, "foot-pedal-switch-momentary", ("Amazon", amz("momentary foot pedal switch")), "Wire to GPIO", "Clutch, camera, energy (simulated)"),
  (1, "IR reflective sensor E18-D80NK", 3.00, "E18-D80NK-infrared-sensor", ("Amazon", amz("E18-D80NK")), "Buy as-is", "Surgeon presence"),
  (1, "Raspberry Pi 5 8 GB + PSU + 64 GB card (QNX 8.0 target running ASKLEPIOS)", 95.00, "raspberry-pi-5-8gb", ("Raspberry Pi resellers", "https://www.raspberrypi.com/products/raspberry-pi-5/"), "Flash the QNX 8.0 RPi image (QNX Everywhere)", "Replaces the PREEMPT_RT mini PC of the original design"),
  (1, "USB / SPI to CAN-FD adapter (2 ch.)", 45.00, "USB-CAN-FD-adapter", ("Amazon", amz("USB CAN FD adapter")), "Buy as-is", "Console ↔ cart link"),
  (1, "2020 extrusion + 3 mm sheet + PETG (frame, armrest)", 60.00, "2020-aluminum-extrusion-kit", ("Amazon", amz("2020 aluminum extrusion kit")), "Saw, tap M5, assemble with corner brackets", ""),
  (1, "Buzzer + LED, wires, connectors", 15.00, "buzzer-LED-kit", ("Amazon", amz("buzzer LED kit")), "Solder", ""),
 ]),
 ("Control electronics (custom boards)", [
  (15, "Joint board: STM32G474 + DRV8353RS + CAN-FD (PCB + parts)", 38.00, "STM32G474-DRV8353RS", ("JLCPCB (PCB + SMT)", "https://jlcpcb.com/"), "4-layer PCB fab + SMT assembly from the KiCad/CETCAD files; hand-solder connectors; flash firmware via SWD", "3 gimbal + 1 roll per instrument arm, 3 for the camera arm"),
  (3, "Stepper driver TMC2209 + connector", 4.00, "TMC2209-stepper-driver", ("Amazon", amz("TMC2209 stepper driver")), "Buy as-is", "If NEMA17 is not driven by the FOC board"),
  (2, "Tendon board: STM32G474 + 4×DRV8313 + 4×HX711 + CAN (PCB + parts)", 48.00, "STM32G474-DRV8313-HX711", ("JLCPCB (PCB + SMT)", "https://jlcpcb.com/"), "PCB fab + SMT; calibrate load cells with weights", "One per mounted instrument"),
  (8, "Load cell 1 kg (bar, 4 wires)", 2.50, "1kg-load-cell", ("Amazon", amz("1kg load cell")), "Mount under idler pulley", "4 per tendon board"),
  (1, "Supervisor board: STM32G0 + discrete logic + 30 A relay + isolated MOSFET", 55.00, "STM32G0-relay-module-30A-optocoupler", ("JLCPCB (PCB + SMT)", "https://jlcpcb.com/"), "PCB fab + SMT; cross-test both cut channels", "Two independent cut channels"),
  (1, "Emergency stop button, 2 NC contacts, with box", 8.00, "emergency-stop-button-2NC", ("Amazon", amz("emergency stop button 2NC")), "Wire both NC contacts", "Never a single-contact button"),
  (1, "Power supply 48 V 10 A (480 W)", 42.00, "48V-10A-power-supply-480W", ("Amazon", amz("48V 10A power supply")), "Buy as-is; fuse and earth", "Motor bus"),
  (1, "Power supply 24 V 5 A", 16.00, "24V-5A-power-supply", ("Amazon", amz("24V 5A power supply")), "Buy as-is", "Logic and brakes"),
  (1, "Power supply 12 V 3 A", 8.00, "12V-3A-power-supply", ("Amazon", amz("12V 3A power supply")), "Buy as-is", "Camera and LEDs"),
  (3, "CAN hub, terminators, twisted-pair CAN cable 20 m", 12.00, "CAN-bus-cable-twisted-pair", ("Amazon", amz("CAN bus twisted pair cable")), "Crimp connectors", "Per arm"),
  (1, "Fuses, holders, terminals, cable glands, 2.5 mm² cable", 40.00, "fuse-holder-terminal-block-kit", ("Amazon", amz("fuse holder terminal block kit")), "Assemble in cabinet", ""),
  (20, "NTC 10 k thermistor with lead", 0.60, "NTC-10k-thermistor-cable", ("LCSC", lcsc("NTC 10k")), "Glue to motor windings", "Motors and supplies"),
 ]),
 ("Patient-side cart", [
  (1, "4040 extrusion 6 × 1000 mm + brackets", 110.00, "4040-aluminum-extrusion-1000mm", ("Amazon", amz("4040 aluminum extrusion 1000mm")), "Saw, tap, assemble", "600 × 600 × 1100 frame"),
  (4, "Industrial caster Ø100 with brake", 9.00, "caster-wheel-100mm-brake", ("Amazon", amz("100mm caster wheel brake")), "Bolt on", ""),
  (1, "Aluminium plate 3 mm 600×600 + 5 mm column anchors", 45.00, "aluminum-plate-600x600-3mm", ("SendCutSend", "https://sendcutsend.com/"), "Laser cut + drill", ""),
  (1, "Electrical enclosure 400×300×200 IP54", 35.00, "electrical-enclosure-400x300x200", ("Amazon", amz("electrical enclosure 400x300x200")), "Drill glands, DIN rail", ""),
 ]),
 ("Test bench, phantom and metrology", [
  (1, "Extrusion table 1200 × 600 with 18 mm MDF top", 90.00, "4040-extrusion-table-frame", ("Amazon", amz("aluminum extrusion table frame")), "Assemble", "Simulated surgical table"),
  (1, "Mould silicone Shore 10, 2 kg", 30.00, "silicone-rubber-shore-10-2kg", ("Amazon", amz("silicone rubber shore 10 mold making")), "Cast in 3D-printed PETG moulds, degas", "Abdominal phantom"),
  (3, "Laparoscopic training trocar Ø10/Ø12 mm", 6.00, "laparoscopic-training-trocar-12mm", ("Amazon", amz("laparoscopic training trocar")), "Buy as-is (training item, not for patients)", "Phantom ports"),
  (3, "Load cell 5 kg + HX711", 3.00, "5kg-load-cell-HX711", ("Amazon", amz("5kg load cell HX711")), "Mount under trocar", "Bench 1: lateral trocar force"),
  (3, "Dial indicator 0.01 mm 0–10 mm + magnetic base", 16.00, "dial-indicator-0.01mm-magnetic-base", ("Amazon", amz("dial indicator 0.01mm magnetic base")), "Buy as-is", "Benches 1, 2, 6"),
  (1, "Camera calibration chessboard 5 mm (glass/aluminium)", 12.00, "camera-calibration-chessboard-glass", ("Amazon", amz("camera calibration checkerboard glass")), "Buy as-is", "Bench 2"),
  (1, "USB camera 120 fps global shutter", 40.00, "120fps-global-shutter-USB-camera", ("Arducam", "https://www.arducam.com/"), "Buy as-is", "Bench 4: latency"),
  (1, "Calibrated weights 100–500 g", 12.00, "calibration-weights-set-500g", ("Amazon", amz("calibration weight set 500g")), "Buy as-is", "Bench 6"),
  (1, "Steel balls Ø3 mm + Ø8 reference rod", 6.00, "steel-balls-3mm-precision", ("Amazon", amz("3mm precision steel balls")), "Glue ball on rod", "Bench 2"),
  (1, "24\" monitor + stand (video tower) + LED arm lamp", 120.00, "24-inch-monitor", ("Amazon", amz("24 inch monitor")), "Buy as-is", "Simulated OR"),
 ]),
]

SERVICES = [
  ("Laser / waterjet / CNC cutting of 5 mm aluminium (≈ 1.2 m², 40 parts)", 350.00, "SendCutSend · Xometry · local laser shop", "https://sendcutsend.com/"),
  ("Turning: 16 drums, 8 wrist pins, 3 shoulder shafts, 6 eccentrics", 250.00, "Xometry · PCBWay CNC · local machinist", "https://www.xometry.com/"),
  ("Wire EDM / fibre laser: 8 jaws + 16 wrist links, 316L 1.5 mm", 180.00, "Xometry · local EDM shop", "https://www.xometry.com/"),
  ("PCB fabrication (4 designs × 5 pcs) + SMT assembly of 18 boards", 600.00, "JLCPCB · PCBWay", "https://jlcpcb.com/"),
]

CUSTOM = [
  ("Parallelogram bars (12) and column plates (6)", "Aluminium 5083/6061, 5 mm", "Laser / waterjet / CNC cutting from DXF; pivot holes reamed H7 in one common jig so all bars match", "±0.1 cut, ±0.02 reamed", "Cutting service; drill press + H7 reamers"),
  ("Cycloidal discs (9), output rings, eccentric housings", "PA-CF (carbon-fibre nylon)", "FDM 0.15 mm, dried filament, hardened nozzle; pin holes reamed Ø4/Ø5", "±0.15", "Enclosed FDM printer, filament dryer"),
  ("Eccentrics (6), shoulder shafts (3)", "303/316L stainless or brass", "Lathe turning", "±0.02", "Lathe or turning service"),
  ("Insertion carriages (3), instrument housings (4), master handle parts", "PA-CF", "FDM; heat-set inserts", "±0.15", "FDM printer, soldering iron"),
  ("Motor covers, brake adapters, electronics brackets, viewer housing", "PETG", "FDM 0.2 mm, 4 perimeters", "±0.2", "FDM printer"),
  ("Tendon drums Ø10 (16)", "303 stainless", "Lathe turning to Ø10 h7, cross-drilled M3 set screw", "±0.02", "Lathe or turning service"),
  ("Wrist links (16) and jaws (8)", "316L stainless 1.5 mm", "Wire EDM or fibre laser; alternative SLM metal print; prototype in PA-CF for kinematics", "±0.05", "EDM / laser service"),
  ("Wrist pins Ø1 / Ø1.5 (8+)", "Stainless", "Cut from pin stock, press-fit", "—", "Side cutters, arbor press"),
  ("Instrument shafts Ø8 × 350, endoscope tube Ø10 × 350", "304 stainless tube", "Tube cutter + deburr; glue PTFE sheath spacers", "±0.5 length", "Tube cutter"),
  ("Nitinol tendons (16)", "NiTi Ø0.3 superelastic", "Cut 0.6 m, crimp Ø1 copper ferrules, run-in 200 cycles at 10 N", "—", "Swaging pliers, load cell"),
  ("Abdominal phantom", "Silicone Shore 10 + PETG", "Cast in 3D-printed moulds, vacuum degassing", "—", "FDM printer, vacuum chamber (optional)"),
  ("Joint, tendon and supervisor boards (18)", "FR-4 4-layer", "PCB fab + SMT assembly, hand-soldered connectors, SWD flashing", "—", "JLCPCB/PCBWay; soldering station; ST-Link"),
  ("Cart frame, console frame, test table", "4040 / 2020 extrusion", "Saw to length, tap ends, assemble with brackets", "±0.5", "Mitre saw, taps"),
]

rows, md = [], []
md.append("# Bill of materials: CET-QUIR robot + ASKLEPIOS controller\n")
md.append("> **Proposed design, research only.** This is the BOM of a *proposed* bench-and-phantom research platform. It is not a medical device and must never be used on people or animals.\n")
md.append("Prices are approximate US$ per unit for typical AliExpress offers, **checked 2026-10-19 and unverified**, without shipping or import duties. AliExpress links are *search* URLs: compare sellers and confirm specifications (datasheet, Kv, phase resistance, contacts) before buying. Quantities are for the full system: 3 arms (2 instrument + 1 camera), 4 instruments, 1 stereo endoscope, console, supervisor, cart, and a test bench with phantom and metrology. Generated by `tools/gen-bom.py`; a CSV is in `docs/bom.csv`.\n")
totals = []
for title, items in SECTIONS:
    md.append(f"\n## {title}\n")
    md.append("| Qty | Part | Unit US$ | Subtotal US$ | Where to buy | Manufacturing / preparation | Notes |")
    md.append("|---:|---|---:|---:|---|---|---|")
    sub = 0
    for q, part, price, slug, (alt, alturl), mfg, notes in items:
        st = q * price; sub += st
        md.append(f"| {q} | {part} | {price:,.2f} | {st:,.2f} | [AliExpress]({ali(slug)}) · [{alt}]({alturl}) | {mfg} | {notes} |")
        rows.append([title, q, part, f"{price:.2f}", f"{st:.2f}", ali(slug), alt, alturl, mfg, notes])
    md.append(f"| | **Subtotal** | | **{sub:,.2f}** | | | |")
    totals.append((title, sub))
md.append("\n## Manufacturing services (estimate, not AliExpress)\n")
md.append("| Service | US$ | Suppliers |")
md.append("|---|---:|---|")
ssum = 0
for s, p, sup, url in SERVICES:
    ssum += p
    md.append(f"| {s} | {p:,.2f} | [{sup}]({url}) |")
    rows.append(["Services", 1, s, f"{p:.2f}", f"{p:.2f}", "", sup, url, "", ""])
md.append(f"| **Subtotal services** | **{ssum:,.2f}** | |")
totals.append(("Manufacturing services", ssum))
md.append("\n## Custom-made parts and how to manufacture them\n")
md.append("| Part | Material | Process | Tolerance (mm) | Equipment / service |")
md.append("|---|---|---|---|---|")
for c in CUSTOM:
    md.append("| " + " | ".join(c) + " |")
md.append("""
**Workshop needed to build it yourself:**
- an enclosed FDM printer with a hardened nozzle (PA-CF and PETG) and a filament dryer;
- a drill press with H7 reamers (Ø4, Ø5, Ø6, Ø13);
- an arbor press for bearings;
- swaging pliers for the ferrules;
- a soldering station and hot-air rework;
- an ST-Link programmer;
- a multimeter and an oscilloscope (for the safe-stop timing test).

Laser cutting, turning, wire EDM and PCB assembly can all be ordered online (see the services above).

**Total material weights:** ≈ 6 kg PETG, ≈ 2.5 kg PA-CF, ≈ 1.2 m² of 5 mm aluminium.
""")
grand = sum(t for _, t in totals)
md.append("\n## Summary\n")
md.append("| Block | US$ |")
md.append("|---|---:|")
for t, v in totals:
    md.append(f"| {t} | {v:,.2f} |")
md.append(f"| **Total materials + services** | **{grand:,.2f}** |")
md.append(f"| Contingency 15 % (breakage, spares, shipping) | {grand*0.15:,.2f} |")
md.append(f"| **Recommended budget** | **{grand*1.15:,.2f}** |")
md.append("""
**Notes**
- Excludes the 3D printer, tools, the development PC and your own labour.
- The QNX controller runs on the Raspberry Pi 5 listed under *Surgeon console*. The QNX 8.0 non-commercial licence is free through QNX Everywhere.
- Buy all nitinol from **one batch**, for the 4 instruments and the fatigue tests (DESIGN §B.4).
- GM5208 motors vary widely between sellers: specify 24N22P with a hollow shaft and ask for the datasheet.
- The e-stop and the supervisor relay must have **double NC contacts**.
- An external report estimates €0.41–0.99 M for a pre-clinical prototype with industrial machining. This BOM describes a laboratory platform built from consumer parts and 3D printing and is **not comparable** to a clinically usable device.
""")
open(os.path.join(ROOT, "docs", "BOM.md"), "w").write("\n".join(md))
with open(os.path.join(ROOT, "docs", "bom.csv"), "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["section", "qty", "part", "unit_usd", "subtotal_usd", "aliexpress_search", "alt_source", "alt_url", "manufacturing", "notes"])
    w.writerows(rows)
print(f"total {grand:,.2f}  with contingency {grand*1.15:,.2f}")
