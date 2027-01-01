# Failures on the way to this gate

Every one has an explanation, and each was fixed in a commit that says what was wrong. None is open.

- **Shelve found nothing to shelve, once.** The test ticked a row the table was about to replace. It now waits for the active
  alarm's own row, and for the alarm set to hold still, as the Acknowledge test did.
- **A Setup row read as empty, and an Overview tile missing, once each.** The labels of a row, and the views inside a page,
  arrive one by one. A fixed pause had covered it. The tests now wait for the row's text and for the views.
- **Three tests of edge-gateway, in the first full run, at e658c28.** A simulation tick under way while the test cleared the plant
  put a pump fault back; the alarm was then acknowledged and never cleared, so raising it again raised nothing. The two
  tests after it failed because the first had not got as far as choosing the site. With that late write put in by hand, the
  old helper failed 5 times of 5 and the new one 0 of 5. The whole gate was run again at the next commit.
- **Two Edge break-checks did not pass again once put back.** Those tests leaned on the test before them for their alarms and
  rosters. Each now sets up its own.
- **The tools check of the collapsed sidebar** opened it again on every second page, because pages shared a session. Each page
  now has its own.
