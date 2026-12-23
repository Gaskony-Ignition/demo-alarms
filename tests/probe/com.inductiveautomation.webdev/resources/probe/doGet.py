def doGet(request, session):
	"""Test probe: reads the gateway directly, never through AlarmDemo.* scripts.

	    ?cmd=tags&paths=[AlarmDemo]a/b,...   value and quality of each tag
	    ?cmd=tagtree&provider=AlarmDemo      count of tags, alarm definitions, folders; persistence of named tags
	    ?cmd=alarms[&open=1]                 every alarm in the live status table (open: not Cleared, Acknowledged)
	    ?cmd=write&paths=..&values=[..]      test set-up: write tags
	    ?cmd=ackall                          test set-up: acknowledge everything
	    ?cmd=scan                            project scan: pick up files changed on disk
	    ?cmd=journalcount[&hours=8]          events the journal profile returns for the window
	    ?cmd=activations&areas=A,B&hours=N   activation rows per priority for those areas
	    ?cmd=rosterset&name=&users=a,b       test set-up: replace a roster's members
	    ?cmd=dropdb&name=Test...             remove a connection a test made
	    ?cmd=sql&q=<name>[&since=<ms>]       a fixed set of read-only journal queries (see QUERIES)
	    ?cmd=resource&type=<t>&name=<n>      one gateway config resource (exists, config)
	    ?cmd=resources&type=<t>              names of a config resource type
	    ?cmd=people                          users of the default source, schedule names
	    ?cmd=wipe                            delete everything Setup creates, back to a blank gateway

	Docstring inside the def on purpose: see the demo's own endpoint.
	"""
	import traceback
	from java.io import File

	params = request['params']
	cmd = params.get('cmd', '')

	def resource(typeId, name):
		from java.lang import Throwable as JThrowable
		try:
			return system.config.getResource(moduleId='ignition', typeId=typeId, name=name)
		except (JThrowable, Exception):
			return None

	def plain(x):
		return system.util.jsonDecode(system.util.jsonEncode(x))

	QUERIES = {
		'tables': "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
		'count': "SELECT COUNT(*) FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%'",
		'countsince': "SELECT COUNT(*) FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%' AND CAST(eventtime AS INTEGER) >= ?",
		'bytype': "SELECT eventtype, COUNT(*) FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%' AND CAST(eventtime AS INTEGER) >= ? GROUP BY eventtype ORDER BY eventtype",
		'acks': "SELECT source, eventtype FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%' AND eventtype = 2 AND CAST(eventtime AS INTEGER) >= ? ORDER BY CAST(eventtime AS INTEGER)",
		'days': "SELECT COUNT(DISTINCT strftime('%Y-%m-%d', CAST(eventtime AS INTEGER)/1000, 'unixepoch')) FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%'",
		'span': "SELECT MIN(CAST(eventtime AS INTEGER)), MAX(CAST(eventtime AS INTEGER)) FROM alarm_events WHERE source LIKE 'prov:AlarmDemo:%'",
		'dbfile': "PRAGMA database_list",
	}

	try:
		if cmd == 'tags':
			paths = [p for p in params.get('paths', '').split(',') if p]
			qvs = system.tag.readBlocking(paths)
			return {'json': {'ok': True, 'tags': dict(
				[(p, {'value': (None if q.value is None else (q.value if isinstance(q.value, (int, long, float, bool)) else unicode(q.value))),
				      'good': bool(q.quality.isGood()), 'quality': unicode(q.quality)})
				 for p, q in zip(paths, qvs)])}}

		if cmd == 'tagtree':
			provider = params.get('provider', 'AlarmDemo')
			root = system.tag.getConfiguration('[%s]' % provider, True)[0]
			counts = {'folders': 0, 'tags': 0, 'alarms': 0}
			byType = {}
			areas = []
			perArea = {}
			def walk(node, top, area):
				for t in node.get('tags', None) or []:
					tt = unicode(t.get('tagType'))
					# _types_ is the provider's own folder of UDT definitions, not the demo's
					if top and unicode(t.get('name')) == '_types_':
						continue
					if top:
						area = unicode(t.get('name'))
					if tt == 'Folder':
						counts['folders'] += 1
						if top:
							areas.append(area)
						walk(t, False, area)
					else:
						perArea[area] = perArea.get(area, 0) + 1
						counts['tags'] += 1
						byType[tt] = byType.get(tt, 0) + 1
						counts['alarms'] += len(t.get('alarms', None) or [])
			walk(root, True, '')
			persistence = {}
			for p in [x for x in params.get('paths', '').split(',') if x]:
				cfg = system.tag.getConfiguration('[%s]%s' % (provider, p), False)[0]
				persistence[p] = unicode(cfg['valuePersistence']) if 'valuePersistence' in cfg.keys() else u'<unset>'
			return {'json': {'ok': True, 'counts': counts, 'areas': sorted(areas), 'perArea': perArea, 'persistence': persistence}}

		if cmd == 'alarms':
			rows = []
			for e in system.alarm.queryStatus(provider=[params.get('provider', 'AlarmDemo')]):
				state = unicode(e.getState())
				if params.get('open', '') and state == u'Cleared, Acknowledged':
					continue
				rows.append({'source': unicode(e.getSource()), 'state': state, 'priority': unicode(e.getPriority())})
			return {'json': {'ok': True, 'alarms': rows}}

		if cmd == 'write':
			# test set-up only: put the plant in a known state without using the demo's own Reset
			paths = [p for p in params.get('paths', '').split(',') if p]
			values = system.util.jsonDecode(params.get('values', '[]'))
			res = system.tag.writeBlocking(paths, values)
			return {'json': {'ok': all([r.isGood() for r in res]), 'quality': [unicode(r) for r in res]}}

		if cmd == 'ackall':
			# test set-up only: clear the board without using the demo's own Acknowledge all
			ids = [unicode(e.getId()) for e in system.alarm.queryStatus(
				state=['ActiveUnacked', 'ClearUnacked'], provider=['AlarmDemo'])]
			if ids:
				system.alarm.acknowledge(ids, 'probe set-up', 'probe')
			return {'json': {'ok': True, 'acknowledged': len(ids)}}

		if cmd == 'scan':
			# pick up project files changed on disk (tests/lib/break.sh edits the gateway's copy)
			system.project.requestScan()
			return {'json': {'ok': True}}

		if cmd == 'journalcount':
			from java.util import Date
			end = Date()
			start = Date(end.getTime() - int(params.get('hours', '8')) * 3600000)
			evts = system.alarm.queryJournal(journalName=params.get('name', 'AlarmDemo'), startDate=start, endDate=end)
			return {'json': {'ok': True, 'count': len(list(evts))}}

		if cmd == 'activations':
			# activation rows (eventtype 0) per priority for the given areas, over the last N hours
			areas = [a for a in params.get('areas', '').split(',') if a]
			since = system.date.toMillis(system.date.addHours(system.date.now(), -int(params.get('hours', '24'))))
			where = ' OR '.join(["source LIKE ?"] * len(areas))
			ds = system.db.runPrepQuery(
				"SELECT priority, COUNT(*) FROM alarm_events WHERE eventtype = 0 AND CAST(eventtime AS INTEGER) >= ? AND (" + where + ") GROUP BY priority",
				[long(since)] + ['prov:AlarmDemo:/tag:%s/%%' % a for a in areas], 'AlarmDemoDB')
			names = ['Diagnostic', 'Low', 'Medium', 'High', 'Critical']
			out = dict([(n, 0) for n in names])
			for r in range(ds.getRowCount()):
				out[names[int(ds.getValueAt(r, 0))]] = int(ds.getValueAt(r, 1))
			return {'json': {'ok': True, 'byPriority': out}}

		if cmd == 'rosterset':
			name = params.get('name', '')
			res = resource('roster-config', name)
			cfg = {'users': [{'profile': 'default', 'userId': u} for u in params.get('users', '').split(',') if u]}
			system.config.replace(moduleId='ignition', typeId='roster-config', name=name, config=cfg, signature=res.getSignature(), actor='probe')
			return {'json': {'ok': True}}

		if cmd == 'dropdb':
			name = params.get('name', '')
			if not name.startswith('Test'):
				return {'json': {'ok': False, 'error': 'only Test* connections can be dropped'}}
			res = resource('database-connection', name)
			if res is not None:
				system.config.delete(moduleId='ignition', typeId='database-connection', name=name, signature=res.getSignature(), actor='probe')
			return {'json': {'ok': True}}

		if cmd == 'sql':
			name = params.get('q', '')
			if name not in QUERIES:
				return {'json': {'ok': False, 'error': 'unknown query ' + name}}
			args = []
			if '?' in QUERIES[name]:
				args = [long(params.get('since', '0'))]
			ds = system.db.runPrepQuery(QUERIES[name], args, params.get('db', 'AlarmDemoDB'))
			return {'json': {'ok': True, 'rows': [[ds.getValueAt(r, c) if not hasattr(ds.getValueAt(r, c), 'toString') else unicode(ds.getValueAt(r, c)) for c in range(ds.getColumnCount())] for r in range(ds.getRowCount())]}}

		if cmd == 'resource':
			res = resource(params.get('type', ''), params.get('name', ''))
			if res is None:
				return {'json': {'ok': True, 'exists': False}}
			return {'json': {'ok': True, 'exists': True, 'config': plain(res.getConfig())}}

		if cmd == 'resources':
			from java.lang import Throwable as JThrowable
			try:
				names = sorted([unicode(r.getName()) for r in system.config.getResources(moduleId='ignition', typeId=params.get('type', ''))])
			except (JThrowable, Exception):
				names = None
			return {'json': {'ok': True, 'names': names}}

		if cmd == 'people':
			users = sorted([unicode(u.get('username')) for u in system.user.getUsers('default')])
			scheds = sorted([unicode(s) for s in system.user.getScheduleNames()])
			return {'json': {'ok': True, 'users': users, 'schedules': scheds}}

		if cmd == 'wipe':
			done = []
			for typeId, name in [('alarm-journal', 'AlarmDemo'), ('tag-provider', 'AlarmDemo')]:
				res = resource(typeId, name)
				if res is not None:
					system.config.delete(moduleId='ignition', typeId=typeId, name=name, signature=res.getSignature(), actor='probe')
					done.append(typeId + '/' + name)
			from java.lang import Thread as JThread
			for typeId in ('roster-config', 'schedule'):
				for n in (['Operations', 'Maintenance', 'Management'] if typeId == 'roster-config' else ['Day Shift', 'Afternoon Shift', 'Night Shift']):
					res = resource(typeId, n)
					if res is not None:
						system.config.delete(moduleId='ignition', typeId=typeId, name=n, signature=res.getSignature(), actor='probe')
						done.append(typeId + '/' + n)
			for u in ['jsmith', 'achen', 'rpatel', 'dwilson', 'moconnor', 'shaddad', 'tnguyen']:
				if u in [unicode(x.get('username')).lower() for x in system.user.getUsers('default')]:
					system.user.removeUser('default', u)
					done.append('user/' + u)
			res = resource('database-connection', 'AlarmDemoDB')
			if res is not None:
				system.config.delete(moduleId='ignition', typeId='database-connection', name='AlarmDemoDB', signature=res.getSignature(), actor='probe')
				done.append('database-connection/AlarmDemoDB')
			JThread.sleep(1500)
			data = File('data')
			for f in ['alarm-demo.db', 'alarm-demo.db-wal', 'alarm-demo.db-shm', 'alarm-demo-settings.json']:
				fh = File(data, f)
				if fh.exists():
					fh.delete()
					done.append('file/' + f)
			return {'json': {'ok': True, 'removed': done}}

		return {'json': {'ok': False, 'error': 'unknown cmd: %s' % cmd}}

	except:
		return {'json': {'ok': False, 'error': traceback.format_exc()}}
