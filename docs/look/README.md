# The new look, Part A: the app beside the reference

Left: docs/design-reference.html. Right: the built app with a real answer (spare model, local database), commit d6475a6.
Laptop is 1440 x 900, phone is 390 x 844. The `states-*` pictures show answers sent by a test instead of a model. Dishes,
counts and checks in them come from the dataset, except the second question: its long name and price are made up to test the layout.

## Differences

Home
1. The menu on a phone has a button for the other pages. The reference hides them. Everything below the menu stands about 2 px lower.
2. "Ask Genie" asks first when a guest still has dishes in the cart.

Chat
3. The menu has "Profile" as well.
4. A dish row shows size and restaurant, and "Add" or "On the bill". On a phone the price stands above the minutes.
5. The counts and the rules are those of the real search, so their number changes. More than 7 rules take two rows on a phone.
6. It says "Up to ₹300", not "Under ₹300", because ₹300 itself fits.
7. The counter is faster (about 3 seconds), and jumps to the end when the bill comes first.
8. Genie's sentence is written by the model. Four lines push the counter down. Until it comes, "500 dishes checked, 5 fit" stands there.
9. New under the counter: other dishes with their menus, tool steps, "Read aloud", suggestions, voice, the rules of this order, manual search.
10. The page moves to the newest message. Older messages become short, with one fold for what they rest on.

Bill
11. Buttons for quantity and "Remove".
12. More facts: asked for in this order, everything the data cannot tell, what each check rests on, number and end time. On a laptop
    the paper scrolls inside the till, so the yes button stays in view.
13. "Limits and group order" stands under the yes button.
14. After the yes the notes go into the fold "5 of 5 checks passed", so that the road is in view.

Road
15. The five stops are written under the road, with the next step, the order number and "Cancel order".
16. The scooter follows the real status, so it waits at each stop. A cancelled order gets a red stamp and no road.

Not in the reference at all: question, refusal, second question, errors, no model, spare model, no dish left.
