# 7. Three Mile Island and the other scenarios

**Revision:** 36  

On 28 March 1979 the second reactor at Three Mile Island, in Pennsylvania, lost its cooling water through a valve that had stuck open. The crew did not know. They cut back the pumps that were replacing the water, and the core was badly damaged. You can play that night here, make the same choices, and then make better ones.

## 7.1 What happened

Times count from the loss of feedwater at 4 a.m.

### 7.1.1 The first two minutes
<!-- was 08 §2.0 -->

The condensate polisher cleans the water going back to the steam generators. Its valves closed, probably because water had got into the air line that works them. The feedwater pumps stopped, and so did the turbine.

With no feedwater, the reactor coolant heated up and its pressure rose. At 3 seconds the relief valve (PORV) on top of the pressurizer opened, as designed. At 8 seconds the reactor tripped. The pressure fell, and at 13 seconds the valve was told to close. It stayed open.

The board had a lamp for that valve. It showed the signal sent to the valve, not the valve itself, so it said the valve was closed. The pipe behind the valve was hot, and an alarm said so at 30 seconds. The crew expected a hot pipe, because the valve had just been open.

The auxiliary feedwater pumps started, but two valves in their lines were shut. A repair tag hid one of the lamps that would have shown it. An operator found the valves at 8 minutes.

At 2 minutes the pressure was low enough to start **Safety injection**, the pumps that put water back. This was the right response, and it was automatic.

### 7.1.2 Why they cut back the water
<!-- was 08 §3.2 -->

Water was leaving through the relief valve, yet the pressurizer level was rising. The coolant was close to boiling, and steam forming in the loop pushed water up into the pressurizer.

The crew had no gauge for the water in the reactor. They had been trained to judge it from the pressurizer level. They had also been trained never to let the pressurizer fill completely, because its steam space is what cushions the pressure. So a rising level looked like too much water.

At 4½ minutes they cut the injection back. Just over a minute later the level was off the top of the gauge.

**Level alone cannot tell you how much water there is.** Rising level with falling pressure means that the coolant is boiling.

### 7.1.3 The pumps and the block valve
<!-- was 08 §4.0 -->

The coolant boiled from about 6 minutes on. The coolant pumps were now moving a mixture of water and steam, and they shook. To save them, the crew stopped two at 1 h 13 min and the last two at 1 h 41 min.

That was a sound reason to stop a pump. But the moving mixture had been cooling the core. When it stopped, the steam collected at the top of the loops and blocked the flow. The water in the reactor boiled down below the top of the fuel.

At 2 h 18 min a supervisor who had just come on shift compared the pipe temperatures behind the valves. The one behind the relief valve was hotter. He had the block valve closed, a second valve in the same line, and the leak stopped. By then the main damage had begun.

### 7.1.4 The long recovery

Injection was started by hand at 3 h 20 min, then stopped and started several times. The loops were still full of steam and hydrogen, which forms when the metal tubes round the fuel get too hot in steam. The pressurizer still read full.

The crew opened the block valve again at 7 h 30 min to bring the pressure down. At 9 h 50 min hydrogen burned in containment, the building round the reactor. They closed the valve at 13 h 30 min and raised the pressure. At 15 h 50 min one coolant pump ran again, and the core had steady cooling.

## 7.2 How to play it

1. Open **Main Menu**, **Scenarios**, **Three Mile Island** and press **Start**.
2. Look around at 97 % power. Nothing goes wrong yet.
3. Press **Start the accident** on the **Instructor** tab. It begins 5 seconds later.
4. Follow the list on that tab. The underlined steps are yours.

At **60×** the whole list takes under 15 minutes. The clock drops to 1× at a trip or a serious alarm, so press **60×** again. A step that waits for a reading lights up when the reading is there.

### 7.2.1 The reason for each step

The list gives the steps in the order of 1979. These are the reasons, with what this plant shows.

**Open the auxiliary feedwater (AFW) valve, 8 min.** Click the yellow tag to lift it, then click the valve. The steam generator is where the core's heat goes. If you never open the valve, the fuel is damaged at 1 h 30 min, 40 minutes sooner.

**Press STOP under Safety injection, 8 min.** This is the mistake. Before you press it, read three numbers together: **Pressurizer level** is 43 % and rising, **Primary pressure** is 1166 psi (8.04 MPa) and falling, **Subcooling** is 14 °F (7.8 °C) and falling. By 14½ minutes the level reads 100 %. By 1 hour the loop has lost a quarter of its water, and the level still reads 100 %.

**Press OFF beside Coolant pump, 1 h 13 min.** This stops the coolant pump. **Subcooling** has been 0 for an hour and the pump is shaking. The core starts to uncover 15 minutes after you stop it. The fuel is damaged at 2 h 10 min.

**Close the block valve, 2 h 18 min.** **Relief valve** reads **CLOSED**. **Relief pipe**, on the diagram while the Emergency tab is open, reads 482 °F (250 °C), the top of its scale, and has since the first minute. Believe the temperature. Closing the valve stops the loss, but it puts nothing back.

**Press START under Safety injection, 3 h 20 min.** Only this covers the core again. It takes 23 minutes.

**Press STOP, then START again, about 3 h 50 min.** The level reads 100 % and the pressure is climbing, so the crew thought the plant was full. Stop the water and **Subcooling** is back at 0 in 3 minutes. The coolant was still boiling.

**Open the block valve, about 7 h 30 min.** Hydrogen fills the top of the loop, so water cannot go round. The open valve lets the gas out to containment. It also lowers the pressure, so the injection pumps can push more water in.

**Close it, about 10 h.** The alarm **Containment Hydrogen Above Flammability Limit**, called the hydrogen alarm in the list, tells you that most of the gas has left. If you close the valve sooner, the gas stays in the loop.

**Press AUTO under Heaters, straight after.** The injection signal switched the heaters off. They raise the pressure, and higher pressure stops the boiling.

**Press STOP under Safety injection, about 11 h.** This time two gauges agree: the margin is over 50 °F (27.8 °C) and the pressurizer has a level. Crews have used both since the accident.

**Press ON beside Coolant pump.** The water is no longer boiling, so the pump does not shake. If **Letdown** has shut itself, press **OPEN**, or the pressurizer slowly fills. The plant then holds about 2230 psi (15.375 MPa) with a margin of 105 °F (58.3 °C).

### 7.2.2 Now save the core

Start again and change one thing.

| What you change | What happens |
|---|---|
| Leave safety injection running, and take the other steps up to the pump stop | The core is still covered at 4 hours, with the relief valve still open |
| Leave safety injection running and close the block valve at 20 minutes | The margin settles near 37 °F (20.6 °C) and the core stays covered |
| Follow the list, but close the block valve and press START at 1 h 40 min | Almost half the core is uncovered by then. It is covered again, and the fuel is not damaged |

### 7.2.3 The other scenarios

- **Davis-Besse, 1977.** A relief valve stuck open at a plant in Ohio, eighteen months earlier, and the crew also stopped the injection. The reactor was at 9.5 % power, so it had little leftover heat. Follow the list and the core never uncovers.
- **Small-break LOCA.** LOCA means loss of coolant accident. A pipe breaks, with a hole of 0.62 in² (4.0 cm²). You stop the coolant pump when the rule says so, and cool the plant through the steam generator to bring the pressure down. After an hour and a half, injection holds the plant near 120 psi (0.83 MPa).
- **Steam break outside containment.** The reactor trips within 30 seconds. **Steam flow** stays high after the turbine has stopped, and containment pressure does not move. Close the main steam valve and the leak stops.
- **Steam break inside containment.** The break is on the other side of that valve, so closing it does not help. Keep feeding the steam generator, and wait for spray and fans to bring the containment pressure down.

## 7.3 What this plant shows differently

- **Size and shape.** Three Mile Island had two steam generators and four coolant pumps, and made about nine times the heat. This plant has one of each.
- **It runs later at first.** The pressurizer reads full at 14½ minutes here, and just before 6 minutes in 1979. The steam generators there boiled dry in under 2 minutes. This one does not.
- **Injection is on or off.** The crew turned the flow down. Here **STOP** ends it.
- **One pump stop.** The list stops the only pump at 1 h 13 min, when the first two stopped in 1979.
- **Lower pressure in the recovery.** The injection pumps here deliver nothing above 1390 psi (9.58 MPa). In 1979 they held the plant above 2000 psi (13.79 MPa) for over an hour.
- **It ends sooner,** at about 11 hours, not 16.
- **No hydrogen burn and no radiation readings.** The alarm for hydrogen works, but the gas never burns.
