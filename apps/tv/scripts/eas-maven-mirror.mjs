// EAS runs this before installing dependencies (the eas-build-pre-install hook).
//
// Maven Central answers 429 to EAS build machines. Gradle asks Central first for
// artifacts that live elsewhere (Expo modules, the foojay plugin) and only moves
// on after a 404, so a 429 fails the build. Google's Central mirror answers 404.
// The Gradle plugin portal redirects libraries it lacks to Central, so the mirror
// also has to come before the portal in every repository list.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const initScript = `
def central = ["repo.maven.apache.org", "repo1.maven.org"]
def mirror = "https://maven-central.storage-download.googleapis.com/maven2/"
def useMirror = { repositories ->
  repositories.all { repo ->
    if (!(repo instanceof MavenArtifactRepository)) return
    if (repo.url?.host in central) repo.url = mirror
    if (repo.url?.host == "plugins.gradle.org" && !repositories.findByName("CentralMirror")) {
      def first = repositories.maven { name = "CentralMirror"; url = mirror }
      repositories.remove(first)
      repositories.addFirst(first)
    }
  }
}
beforeSettings { settings ->
  useMirror(settings.buildscript.repositories)
  useMirror(settings.pluginManagement.repositories)
  useMirror(settings.dependencyResolutionManagement.repositories)
}
allprojects {
  useMirror(buildscript.repositories)
  useMirror(repositories)
}
`;

const dir = join(process.env.GRADLE_USER_HOME ?? join(homedir(), ".gradle"), "init.d");
mkdirSync(dir, { recursive: true });
const file = join(dir, "maven-central-mirror.gradle");
writeFileSync(file, initScript);
console.log(`Wrote ${file}`);
