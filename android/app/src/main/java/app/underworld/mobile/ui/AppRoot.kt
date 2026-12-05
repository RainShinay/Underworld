package app.underworld.mobile.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Key
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.SportsEsports
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import app.underworld.mobile.R
import app.underworld.mobile.ui.components.BrandLockup
import app.underworld.mobile.ui.components.MeshMark
import app.underworld.mobile.ui.theme.Ink
import app.underworld.mobile.ui.theme.OnLime

@Composable
fun AppRoot(viewModel: AppViewModel) {
 val state by viewModel.state.collectAsStateWithLifecycle()
 val snackbar = remember { SnackbarHostState() }

 LaunchedEffect(state.notice) {
 val notice = state.notice ?: return@LaunchedEffect
 snackbar.showSnackbar(notice)
 viewModel.consumeNotice()
 }

 Box(
 modifier = Modifier
 .fillMaxSize()
 .background(MaterialTheme.colorScheme.background)
 ) {
 when {
 state.booting -> Splash()
 state.consentUnknown -> ConsentScreen(
 onAllow = { viewModel.chooseTelemetry(true) },
 onDecline = { viewModel.chooseTelemetry(false) }
 )
 state.account == null -> AuthScreen(
 state = state,
 apiConfigured = viewModel.apiConfigured,
 onSignIn = viewModel::signIn,
 onRegister = viewModel::register,
 onStartBrowserSignIn = viewModel::startBrowserSignIn,
 onCheckBrowserSignIn = viewModel::checkBrowserSignIn,
 onCancelBrowserSignIn = viewModel::cancelBrowserSignIn
 )
 else -> MainScaffold(viewModel, state)
 }
 SnackbarHost(
 hostState = snackbar,
 modifier = Modifier
 .align(Alignment.BottomCenter)
 .navigationBarsPadding()
 .padding(horizontal = 16.dp)
 .padding(bottom = if (state.account == null || state.consentUnknown) 16.dp else 84.dp)
 )
 }
}

@Composable
private fun Splash() {
 Box(
 modifier = Modifier.fillMaxSize(),
 contentAlignment = Alignment.Center
 ) {
 Column(horizontalAlignment = Alignment.CenterHorizontally) {
 MeshMark(size = 54.dp)
 Spacer(Modifier.height(18.dp))
 BrandLockup()
 }
 }
}

@Composable
private fun MainScaffold(viewModel: AppViewModel, state: AppState) {
 val networkViewModel: NetworkViewModel = viewModel()
 val uri = LocalUriHandler.current
 var tab by rememberSaveable { mutableIntStateOf(0) }
 BackHandler(enabled = tab != 0) { tab = 0 }

 Scaffold(
 containerColor = MaterialTheme.colorScheme.background,
 bottomBar = {
 NavigationBar(
 containerColor = MaterialTheme.colorScheme.surface,
 tonalElevation = 0.dp
 ) {
 NavigationBarItem(
 selected = tab == 0,
 onClick = { tab = 0 },
 icon = { Icon(Icons.Outlined.Key, contentDescription = null) },
 label = { Text("Доступ") },
 colors = navColors()
 )
 NavigationBarItem(
 selected = tab == 1,
 onClick = { tab = 1 },
 icon = { Icon(Icons.Outlined.Public, contentDescription = null) },
 label = { Text("Сеть") },
 colors = navColors()
 )
 NavigationBarItem(
 selected = tab == 2,
 onClick = { tab = 2 },
 icon = { Icon(Icons.Outlined.SportsEsports, contentDescription = null) },
 label = { Text("Игры") },
 colors = navColors()
 )
 NavigationBarItem(
 selected = tab == 3,
 onClick = { tab = 3 },
 icon = { Icon(Icons.Outlined.Person, contentDescription = null) },
 label = { Text("Аккаунт") },
 colors = navColors()
 )
 NavigationBarItem(
 selected = tab == 4,
 onClick = { tab = 4 },
 icon = { Icon(Icons.Outlined.Info, contentDescription = null) },
 label = { Text("О приложении") },
 colors = navColors()
 )
 }
 }
 ) { padding ->
 when (tab) {
 0 -> LicensesScreen(
 state = state,
 onRefresh = viewModel::refresh,
 onClaim = { key, done -> viewModel.claim(key, done) },
 onActivate = viewModel::activate,
 onRelease = { licenseId, deviceId, done -> viewModel.releaseDevice(licenseId, deviceId, done) },
 onBlock = { licenseId, deviceId, blocked, done -> viewModel.setBlocked(licenseId, deviceId, blocked, done) },
 deviceLabel = viewModel.deviceLabel,
 onDismissError = viewModel::clearError,
 modifier = Modifier.padding(padding)
 )
 1 -> NetworkScreen(
 viewModel = networkViewModel,
 modifier = Modifier.padding(padding)
 )
 2 -> Box(modifier = Modifier.padding(padding)) {
 GamesScreen(
 account = state.account,
 games = state.games,
 routes = state.gameRoutes,
 loading = state.gamesLoading,
 ping = state.gamePing,
 pinging = state.gamePinging,
 error = state.gameError,
 onLoad = { viewModel.loadGames() },
 onPing = viewModel::pingGame,
 onOpenAccount = { tab = 3 }
 )
 }
 3 -> AccountScreen(
 account = state.account ?: return@Scaffold,
 licenses = state.licenses,
 loading = state.loadingLicenses,
 working = state.working,
 error = state.error,
 onRefresh = viewModel::refresh,
 onOpenWeb = { uri.openUri(viewModel.accountUrl) },
 onStartTrial = viewModel::startTrial,
 onTelemetryChange = { viewModel.chooseTelemetry(it) },
 onClaim = { key, done -> viewModel.claim(key, done) },
 onRelease = { licenseId, deviceId, done -> viewModel.releaseDevice(licenseId, deviceId, done) },
 onSetBlocked = { licenseId, deviceId, blocked, done ->
 viewModel.setBlocked(licenseId, deviceId, blocked, done)
 },
 onLogout = viewModel::logout,
 onChangePassword = viewModel::changePassword,
 onDeleteAccount = viewModel::deleteAccount
 )
 else -> AboutScreen(
 state = state,
 apiConfigured = viewModel.apiConfigured,
 apiHost = viewModel.apiHost,
 onCheck = viewModel::checkHealth,
 onDismissError = viewModel::clearError,
 modifier = Modifier.padding(padding)
 )
 }
 }
}

@Composable
private fun navColors() = NavigationBarItemDefaults.colors(
 selectedIconColor = OnLime,
 selectedTextColor = MaterialTheme.colorScheme.onSurface,
 indicatorColor = MaterialTheme.colorScheme.primary,
 unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
 unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
)
