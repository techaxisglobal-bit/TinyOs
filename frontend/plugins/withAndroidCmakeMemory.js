const { withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const GRADLE_BLOCK_START = '// @tinyos-cmake-memory-start';
const GRADLE_BLOCK_END = '// @tinyos-cmake-memory-end';

const CMAKE_POOLS_SNIPPET = `${GRADLE_BLOCK_START}
subprojects { subproject ->
  def configureTinyOsCmakePools = {
    def androidComponentsExt = subproject.extensions.findByName('androidComponents')
    if (androidComponentsExt != null) {
      androidComponentsExt.finalizeDsl { extension ->
        if (extension.externalNativeBuild?.cmake?.path != null) {
          extension.defaultConfig.externalNativeBuild.cmake.arguments(
            '-DCMAKE_JOB_POOLS=compile=1;link=1',
            '-DCMAKE_JOB_POOL_COMPILE=compile',
            '-DCMAKE_JOB_POOL_LINK=link'
          )
        }
      }
    }
  }
  subproject.plugins.withId('com.android.library') { configureTinyOsCmakePools() }
  subproject.plugins.withId('com.android.application') { configureTinyOsCmakePools() }
}
${GRADLE_BLOCK_END}`;

function setGradleProperty(properties, key, value) {
  const existing = properties.find((item) => item.type === 'property' && item.key === key);
  if (existing) {
    existing.value = value;
  } else {
    properties.push({ type: 'property', key, value });
  }
}

function stripTaggedBlock(contents) {
  const pattern = new RegExp(`\\n?${GRADLE_BLOCK_START}[\\s\\S]*?${GRADLE_BLOCK_END}\\n?`, 'g');
  return contents.replace(pattern, '\n').trimEnd();
}

/**
 * Expo config plugin to cap native C++/CMake Ninja concurrency and Kotlin/Gradle JVM memory
 * so Android App Bundle release builds fit comfortably within 15.62 GB EAS builders.
 */
module.exports = function withAndroidCmakeMemory(config) {
  config = withGradleProperties(config, (modConfig) => {
    setGradleProperty(
      modConfig.modResults,
      'org.gradle.jvmargs',
      '-Xmx2560m -XX:MaxMetaspaceSize=768m -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8'
    );
    setGradleProperty(
      modConfig.modResults,
      'kotlin.daemon.jvmargs',
      '-Xmx1024m -XX:MaxMetaspaceSize=256m'
    );
    setGradleProperty(modConfig.modResults, 'org.gradle.parallel', 'false');
    setGradleProperty(modConfig.modResults, 'org.gradle.workers.max', '1');
    return modConfig;
  });

  config = withProjectBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      return modConfig;
    }
    const clean = stripTaggedBlock(modConfig.modResults.contents);
    const target = 'apply plugin: "expo-root-project"';
    if (clean.includes(target)) {
      modConfig.modResults.contents = clean.replace(target, `${CMAKE_POOLS_SNIPPET}\n\n${target}`) + '\n';
    } else {
      modConfig.modResults.contents = `${clean}\n\n${CMAKE_POOLS_SNIPPET}\n`;
    }
    return modConfig;
  });

  return config;
};
