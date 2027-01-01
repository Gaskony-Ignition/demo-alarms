"""Download this project: the running project as a zip another gateway can import.

Shared by the demos and tools: copied unchanged from tool-theme-manager's shared/download/, and the
check.sh copied with it fails when this file differs. The ProjectDownload view is the only caller.
"""
import re
import time
import zipfile

from java.io import FileOutputStream, InputStream, IOException
from java.lang import Throwable
from java.nio.file import Files, OpenOption, StandardOpenOption
from java.util.concurrent import TimeUnit
from java.util.concurrent.atomic import AtomicBoolean
from jarray import array

LIMIT = 3      # files one user may take
WINDOW = 60    # in this many seconds
IDLE = 330     # seconds unread before a file is dropped; Perspective forgets an unfetched download after 300

SIGN_IN = "Sign in to download this project."
BUSY = "Another download is being prepared. Try again in a moment."
TOO_MANY = "You have taken %d downloads in the last minute. Try again in a minute." % LIMIT
FAILED = "The file could not be made on this gateway. The gateway's log says why (logger projectdownload)."

_building = AtomicBoolean(False)    # one export at a time in this project
_taken = {}                         # user name: when they took each recent file; changed only while _building


class _File(InputStream):
	"""The temp file as a stream that closes at its end, which Perspective does not do. Closing deletes the file."""

	def __init__(self, path):
		self.source = Files.newInputStream(path, array([StandardOpenOption.DELETE_ON_CLOSE], OpenOption))
		self.used = time.time()
		self.ended = False

	def read(self, *args):
		"""As InputStream.read, in each of its forms."""
		if self.ended:
			return -1
		if self.source is None:
			raise IOException("this download has expired")
		self.used = time.time()
		count = self.source.read(*args)
		if count == -1:
			self.ended = True
			self.close()
		return count

	def close(self):
		"""Close and delete the file; safe to call again."""
		source, self.source = self.source, None
		if source is not None:
			source.close()


def _gateway():
	# Not part of the documented API, so imported where a gateway without it can still answer in plain words.
	from com.inductiveautomation.ignition.gateway import IgnitionGateway
	return IgnitionGateway.get()


def _manifest(name):
	return _gateway().getProjectManager().getManifests()[name]


def _version(title):
	"""'v1.2.3' from a Title ending in 'v1.2.3' or '1.2.3'; 'dev' from any other."""
	found = re.search(r"(?:^|\s)v?(\d+\.\d+\.\d+)$", title or "")
	return "v" + found.group(1) if found else "dev"


def _expire(opened):
	"""Close `opened` once nobody has read it for IDLE seconds: never fetched, or the browser went away part way."""
	def look():
		left = IDLE - (time.time() - opened.used)
		if left <= 0:
			opened.close()
		elif opened.source is not None:
			_expire(opened)
	left = max(1, int(IDLE - (time.time() - opened.used)) + 1)
	_gateway().getExecutionManager().executeOnce(look, left, TimeUnit.SECONDS)


def _build(name):
	"""Write project `name` to a temp file with the gateway's own project export; returns it opened, as a _File.

	The export holds the project's resources and nothing else in its folder (.git, logs, caches), and goes to
	disk as it is made, so a large project is never held in memory. The licence and notice are added beside
	project.json from the projectnotices script, since a gateway keeps no such file through an import."""
	import projectnotices
	gateway = _gateway()
	path = Files.createTempFile(gateway.getSystemManager().getTempDir().toPath(), "project-download-", ".zip")
	try:
		stream = FileOutputStream(path.toFile())
		try:
			gateway.getProjectManager().export(name, stream)
		finally:
			stream.close()
		target = zipfile.ZipFile(path.toString(), "a", zipfile.ZIP_DEFLATED)
		try:
			for filename, lines in projectnotices.FILES:
				target.writestr(filename, u"\n".join(lines).encode("utf-8"))
		finally:
			target.close()
		return _File(path)
	except (Exception, Throwable):
		Files.deleteIfExists(path)
		raise


def _profile(name):
	"""The project's audit profile: the one its properties name, else '<project>_Audit' if the gateway has it, else None."""
	gateway = _gateway()
	named = gateway.getProjectManager().getProjectProps(name).getAuditProfileName()
	usual = name + "_Audit"
	return named or (usual if usual in gateway.getAuditManager().getAvailableAuditProfiles() else None)


def _record(session, name, result, reason=""):
	"""One line in the gateway's log, and one audit record where the project has a profile, for every attempt.
	result: ok, failed, busy, too many or refused. Never raises: a lost record must not cost the user the file."""
	logger = system.util.getLogger("projectdownload")
	auth = session.props.auth
	user = unicode(auth.user.userName) if auth.authenticated else u"(not signed in)"
	address = unicode(session.props.address or "unknown")
	version = about()["version"] or "unknown"
	line = u"%s from %s asked for %s %s: %s" % (user, address, name, version, result)
	if reason:
		logger.error(u"%s: %s" % (line, reason))
	else:
		logger.info(line)
	try:
		profile = _profile(name)
		if profile:
			system.util.audit(action="Download project", actionTarget=name, actionValue="%s: %s" % (version, result),
				auditProfile=profile, actor=user, actorHost=address)
	except (Exception, Throwable) as e:
		if not reason:    # a gateway that cannot export has already said why
			logger.warn("no audit record for that attempt: %s" % e)


def about():
	"""{'version': 'v1.2.3' or 'dev', 'parent': the parent project's name or ''}, or both '' where the gateway cannot say."""
	try:
		manifest = _manifest(system.util.getProjectName())
		return {"version": _version(manifest.title()), "parent": manifest.parent() or ""}
	except (Exception, Throwable):
		return {"version": "", "parent": ""}    # send() logs the reason when the button is pressed


def _send(session, page, name):
	"""send() for a signed-in user who holds the build: (what the row says, the result, why it failed)."""
	user = unicode(session.props.auth.user.userName)
	now = time.time()
	recent = [t for t in _taken.get(user, []) if now - t < WINDOW]
	if len(recent) >= LIMIT:
		return TOO_MANY, "too many", ""
	try:
		version = _version(_manifest(name).title())
		opened = _build(name)
		try:
			_expire(opened)
			system.perspective.download("%s-%s.zip" % (name, version), opened, "application/zip",
				sessionId=str(session.props.id), pageId=str(page.props.pageId))
		except (Exception, Throwable):
			opened.close()
			raise
	except (Exception, Throwable) as e:
		return FAILED, "failed", unicode(e) or "no reason given"
	_taken[user] = recent + [now]
	return "", "ok", ""


def send(session, page):
	"""Send the running project to the page's browser. Returns '' when sent, else the reason nothing was.

	Both checks are the gateway's: it refuses a browser's write to session.props.auth, and the project is
	the one this script runs in, so nothing the browser sends picks a file or a folder."""
	name = system.util.getProjectName()
	if not session.props.auth.authenticated:
		_record(session, name, "refused")
		return SIGN_IN
	if not _building.compareAndSet(False, True):
		_record(session, name, "busy")
		return BUSY
	try:
		says, result, reason = _send(session, page, name)
	finally:
		_building.set(False)
	_record(session, name, result, reason)
	return says
